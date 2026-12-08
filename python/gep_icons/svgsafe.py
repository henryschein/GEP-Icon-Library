"""Safe parsing, validation and conservative normalization of untrusted SVG files.

Every uploaded SVG is treated as untrusted:

* XML is parsed with defusedxml (no DTDs, entities or external resources).
* Only an allowlist of SVG elements may appear; scripts, event handlers,
  external references, foreignObject, embedded images, animation and <style>
  sheets are rejected with a plain-language reason.
* Normalization only applies transformations that do not change appearance.
  Anything ambiguous is reported as "needs review" instead of being "fixed".
"""
from __future__ import annotations

import math
import re
from dataclasses import dataclass, field
from xml.etree import ElementTree as ET

import defusedxml.ElementTree as DET
from defusedxml import DefusedXmlException

SVG_NS = "http://www.w3.org/2000/svg"
XLINK_NS = "http://www.w3.org/1999/xlink"
XML_NS = "http://www.w3.org/XML/1998/namespace"

# Keep ElementTree's default ns0/ns1 prefixes. The existing sprite uses them, and
# the viewer's SVG/PNG download code is written for that serialization.

# Namespaces written by design tools. Their content is editor metadata and is removed.
EDITOR_NS_PREFIXES = (
    "http://ns.adobe.com/",
    "http://www.inkscape.org/namespaces/inkscape",
    "http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd",
    "http://inkscape.sourceforge.net/DTD/sodipodi-0.dtd",
    "http://www.w3.org/1999/02/22-rdf-syntax-ns#",
    "http://creativecommons.org/ns#",
    "http://web.resource.org/cc/",
    "http://purl.org/dc/elements/1.1/",
    "http://www.bohemiancoding.com/sketch/ns",
    "http://www.serif.com/",
    "http://www.figma.com/figma/ns",
    "adobe:ns:meta/",
)

ALLOWED_ELEMENTS = {
    "svg", "g", "defs", "use", "symbol", "path", "rect", "circle", "ellipse", "line",
    "polyline", "polygon", "text", "tspan", "textPath", "clipPath", "mask",
    "linearGradient", "radialGradient", "stop", "pattern", "marker", "title", "desc",
    "metadata", "filter", "feBlend", "feColorMatrix", "feComponentTransfer",
    "feComposite", "feConvolveMatrix", "feDiffuseLighting", "feDisplacementMap",
    "feDistantLight", "feDropShadow", "feFlood", "feFuncA", "feFuncB", "feFuncG",
    "feFuncR", "feGaussianBlur", "feMerge", "feMergeNode", "feMorphology", "feOffset",
    "fePointLight", "feSpecularLighting", "feSpotLight", "feTile", "feTurbulence",
}

# Plain-language reasons for elements that are never published.
REJECTED_ELEMENTS = {
    "script": "contains a <script> element. Scripts are never allowed in published assets.",
    "foreignObject": "contains <foreignObject>, which can embed HTML. Re-export the artwork as plain vector shapes.",
    "image": "embeds an <image> (a raster picture or external file). Only vector shapes can go in the sprite.",
    "feImage": "uses a filter that loads an image (<feImage>).",
    "a": "contains a link (<a>). Assets can't contain links.",
    "style": ("contains a <style> sheet. In a shared sprite, its CSS would leak into every other icon. "
              "Re-export with 'Presentation Attributes' (Illustrator: File > Export > SVG > Styling) instead."),
    "animate": "contains animation (<animate>). Animation isn't supported in the sprite.",
    "animateMotion": "contains animation (<animateMotion>).",
    "animateTransform": "contains animation (<animateTransform>).",
    "animateColor": "contains animation (<animateColor>).",
    "set": "contains a <set> animation element, which can rewrite attributes at runtime.",
    "mpath": "contains animation (<mpath>).",
    "discard": "contains a <discard> element.",
    "iframe": "contains an <iframe>.",
    "video": "contains <video>.",
    "audio": "contains <audio>.",
    "canvas": "contains <canvas>.",
    "switch": "contains <switch>, which renders differently per viewer. Flatten the artwork before exporting.",
    "font": "contains an embedded SVG font. Convert text to outlines.",
    "font-face": "contains an embedded font. Convert text to outlines.",
    "cursor": "contains a <cursor> element.",
    "view": "contains a <view> element.",
    "handler": "contains an event handler element.",
    "listener": "contains an event listener element.",
}

# Shapes that draw something.
DRAWABLE = {"path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "text", "use"}
# Containers whose children are not drawn directly.
NON_RENDERED = {"defs", "clipPath", "mask", "linearGradient", "radialGradient", "pattern",
                "marker", "symbol", "filter", "title", "desc", "metadata"}

# Presentation properties that are inherited by children (subset relevant to icons).
INHERITED_PROPS = (
    "fill", "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-linecap",
    "stroke-linejoin", "stroke-miterlimit", "stroke-dasharray", "stroke-dashoffset",
    "stroke-opacity", "color", "clip-rule", "font-family", "font-size", "font-weight",
    "visibility",
)
# Properties that apply to the element itself (not inherited) but which a <g> wrapper preserves.
GROUP_PROPS = ("opacity", "transform")

# The previous generator added vector-effect to any element whose tag *contained* one of
# path/circle/rect/line/polyline/polygon (case-sensitive). These are the SVG elements that
# matched ("linearGradient" contains "line"). Keeping the same set preserves the existing
# rendering contract exactly.
LEGACY_VECTOR_EFFECT_TAGS = {"path", "rect", "line", "polyline", "polygon", "circle", "linearGradient"}

COLOR_PROPS = ("fill", "stroke", "stop-color", "color", "flood-color", "lighting-color")

PUBLIC_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]*$")
FILENAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]*\.svg$", re.IGNORECASE)
NUMBER_RE = re.compile(r"[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?")
PATH_DATA_RE = re.compile(r"^[\sMmZzLlHhVvCcSsQqTtAa0-9eE+\-.,]*$")
LENGTH_RE = re.compile(r"^\s*([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)\s*(px)?\s*$")
URL_REF_RE = re.compile(r"url\(\s*(['\"]?)(.*?)\1\s*\)", re.IGNORECASE)
STANDARD_DOCTYPE_RE = re.compile(
    rb"<!DOCTYPE\s+svg\s+PUBLIC\s+\"[^\"<>\[\]]*\"\s+\"[^\"<>\[\]]*\"\s*>", re.IGNORECASE)
NAMED_COLORS_NONE = {"none", "currentcolor", "transparent", "inherit", "initial", "unset", ""}


def local(tag: str) -> str:
    return tag.rsplit("}", 1)[-1] if isinstance(tag, str) else ""


def ns_of(tag: str) -> str:
    return tag[1:].split("}", 1)[0] if isinstance(tag, str) and tag.startswith("{") else ""


def is_editor_ns(ns: str) -> bool:
    return any(ns.startswith(p) for p in EDITOR_NS_PREFIXES)


def parse_style(style: str) -> list[tuple[str, str]]:
    out = []
    for part in (style or "").split(";"):
        if ":" in part:
            k, v = part.split(":", 1)
            out.append((k.strip().lower(), v.strip()))
    return out


def own_props(el: ET.Element) -> dict[str, str]:
    props = {}
    for k in INHERITED_PROPS + GROUP_PROPS:
        if k in el.attrib:
            props[k] = el.attrib[k]
    for k, v in parse_style(el.attrib.get("style", "")):
        if k in INHERITED_PROPS or k in GROUP_PROPS:
            props[k] = v
    return props


@dataclass
class Finding:
    level: str  # "error" | "review" | "change" | "advisory"
    message: str

    def to_dict(self):
        return {"level": self.level, "message": self.message}


@dataclass
class AssetResult:
    path: str                      # repo-relative source path
    folder: str
    filename: str
    public_id: str | None = None
    asset_type: str | None = None
    view_box: str | None = None
    findings: list[Finding] = field(default_factory=list)
    root: ET.Element | None = None           # normalized root (None when rejected)
    original_sanitized: bytes | None = None  # original minus editor metadata, for previews
    mono_color: str | None = None            # original single color, if recolored
    content_hash: str | None = None
    geometry: list[int] | None = None
    changed: bool = True                     # changed in this pull request / push

    def add(self, level, message):
        self.findings.append(Finding(level, message))

    @property
    def status(self) -> str:
        levels = {f.level for f in self.findings}
        if "error" in levels:
            return "rejected"
        if "review" in levels:
            return "needs_review"
        if "change" in levels:
            return "normalized"
        return "passed"


class Rejected(Exception):
    pass


# ---------------------------------------------------------------------------
# Parsing
# ---------------------------------------------------------------------------

def safe_parse(raw: bytes, result: AssetResult) -> ET.Element | None:
    data = raw
    if data.startswith(b"\xef\xbb\xbf"):
        data = data[3:]
    m = STANDARD_DOCTYPE_RE.search(data)
    if m:
        # The standard SVG 1.0/1.1 DOCTYPE (no internal subset) is inert; strip it so the
        # strict no-DTD parser can read the file. Any other DOCTYPE is rejected below.
        data = data[:m.start()] + data[m.end():]
        result.add("change", "Removed the standard SVG DOCTYPE line added by the design tool (it has no effect).")
    try:
        root = DET.fromstring(data, forbid_dtd=True, forbid_entities=True, forbid_external=True)
    except DefusedXmlException:
        result.add("error", "The file declares a DOCTYPE, entities or external references. "
                            "These are blocked for security. Re-export the SVG without a DOCTYPE.")
        return None
    except ET.ParseError as e:
        result.add("error", f"The file isn't valid XML, so it can't be read as an SVG ({e}). "
                            "Re-export it from the design tool.")
        return None
    except ValueError as e:  # e.g. encoding problems
        result.add("error", f"The file couldn't be read as text ({e}).")
        return None
    if root.tag != f"{{{SVG_NS}}}svg":
        if local(root.tag) == "svg":
            result.add("error", "The <svg> element is missing xmlns=\"http://www.w3.org/2000/svg\", "
                                "so browsers won't render it as an image. Re-export from the design tool.")
        else:
            result.add("error", f"The file's top element is <{local(root.tag)}>, not <svg>.")
        return None
    return root


def parse_length(value: str | None) -> float | None:
    if value is None:
        return None
    m = LENGTH_RE.match(value)
    if not m:
        return None
    v = float(m.group(1))
    return v if math.isfinite(v) else None


def parse_viewbox(value: str | None) -> tuple[float, float, float, float] | None:
    if value is None:
        return None
    parts = re.split(r"[\s,]+", value.strip())
    if len(parts) != 4:
        return None
    try:
        nums = tuple(float(p) for p in parts)
    except ValueError:
        return None
    if not all(math.isfinite(n) for n in nums):
        return None
    return nums  # type: ignore[return-value]


def fmt_num(n: float) -> str:
    return str(int(n)) if float(n).is_integer() else repr(float(n))


# ---------------------------------------------------------------------------
# Validation and normalization
# ---------------------------------------------------------------------------

def iter_with_parent(root):
    stack = [(root, None, 0)]
    while stack:
        el, parent, depth = stack.pop()
        yield el, parent, depth
        for child in reversed(list(el)):
            stack.append((child, el, depth + 1))


def strip_editor_content(root: ET.Element, result: AssetResult) -> None:
    """Remove editor-only elements/attributes. Reject unknown foreign content."""
    removed_elements = 0
    removed_attrs = 0
    for el, parent, _ in list(iter_with_parent(root)):
        ns = ns_of(el.tag)
        if not isinstance(el.tag, str):
            continue
        if ns and ns != SVG_NS:
            if is_editor_ns(ns):
                if parent is not None:
                    _remove_keep_tail(parent, el)
                    removed_elements += 1
                continue
            raise Rejected(f"contains a <{local(el.tag)}> element from an unknown namespace ({ns}). "
                           "Only plain SVG content can be published.")
        if ns == SVG_NS and local(el.tag) == "metadata" and parent is not None:
            _remove_keep_tail(parent, el)
            removed_elements += 1
            continue
        for attr in list(el.attrib):
            ans = ns_of(attr)
            name = local(attr)
            if name.lower().startswith("on"):
                continue  # handled (rejected) in validate_content
            if ans in ("", SVG_NS):
                if name.startswith("data-"):
                    del el.attrib[attr]
                    removed_attrs += el is not root  # root attributes never reach the sprite anyway
                continue
            if ans in (XLINK_NS, XML_NS):
                continue
            del el.attrib[attr]  # editor or unknown namespaced attribute (inert in browsers)
            removed_attrs += el is not root
    if removed_elements or removed_attrs:
        bits = []
        if removed_elements:
            bits.append(f"{removed_elements} editor metadata element(s)")
        if removed_attrs:
            bits.append(f"{removed_attrs} editor-only attribute(s)")
        result.add("change", "Removed " + " and ".join(bits) + " (no visual effect).")


def _remove_keep_tail(parent, el):
    parent.remove(el)


def reject_dangerous_anywhere(root: ET.Element) -> None:
    """Scripts and similar content are rejected even when wrapped in editor metadata or in a
    foreign namespace. They are never just silently stripped."""
    for el in root.iter():
        if not isinstance(el.tag, str):
            continue
        name = local(el.tag)
        if name in ("script", "foreignObject", "iframe", "object", "embed", "handler", "listener"):
            raise Rejected(REJECTED_ELEMENTS.get(name, f"contains an unsafe <{name}> element."))
        for attr in el.attrib:
            if local(attr).lower().startswith("on"):
                raise Rejected(f"has an event handler attribute ({local(attr)}=...). Scripts are never allowed.")


def href_of(el):
    return el.attrib.get(f"{{{XLINK_NS}}}href", el.attrib.get("href"))


def validate_content(root: ET.Element, result: AssetResult, limits: dict) -> None:
    count = 0
    path_chars = 0
    ids: dict[str, int] = {}
    for el, _parent, depth in iter_with_parent(root):
        if not isinstance(el.tag, str):
            continue
        count += 1
        if depth > limits["max_depth"]:
            raise Rejected(f"is nested more than {limits['max_depth']} levels deep. Simplify the groups and re-export.")
        name = local(el.tag)
        if name in REJECTED_ELEMENTS:
            raise Rejected(REJECTED_ELEMENTS[name])
        if name not in ALLOWED_ELEMENTS:
            raise Rejected(f"contains an unsupported element <{name}>.")
        for attr, value in el.attrib.items():
            aname = local(attr)
            low = aname.lower()
            vlow = value.lower()
            if low.startswith("on"):
                raise Rejected(f"has an event handler attribute ({aname}=...). Scripts are never allowed.")
            if "javascript:" in vlow.replace(" ", "") or "vbscript:" in vlow:
                raise Rejected(f"has a script URL in the {aname} attribute.")
            if aname == "href":
                if not value.strip().startswith("#"):
                    raise Rejected(f"links to an external resource ({aname}=\"{value[:80]}\"). "
                                   "Only references inside the same file are allowed.")
            for _q, target in URL_REF_RE.findall(value):
                if not target.strip().startswith("#"):
                    raise Rejected(f"loads an external resource (url({target[:80]})) in {aname}. "
                                   "Only references inside the same file are allowed.")
            if aname == "style":
                if "@import" in vlow or "expression(" in vlow or "behavior:" in vlow or "-moz-binding" in vlow:
                    raise Rejected("has unsafe CSS in a style attribute.")
            if aname == "id":
                ids[value] = ids.get(value, 0) + 1
        if name == "path":
            d = el.attrib.get("d", "")
            path_chars += len(d)
            if not PATH_DATA_RE.match(d) or (d.strip() and d.strip()[0] not in "Mm"):
                raise Rejected("has a <path> with malformed path data. Re-export the artwork.")
        if name in ("polyline", "polygon"):
            pts = el.attrib.get("points", "")
            nums = NUMBER_RE.findall(pts)
            if re.sub(r"[\s,]", "", NUMBER_RE.sub("", pts)) or len(nums) % 2:
                raise Rejected(f"has a <{name}> with malformed points. Re-export the artwork.")
        for geo in ("width", "height", "r", "rx", "ry"):
            if geo in el.attrib and name in ("rect", "circle", "ellipse"):
                v = parse_length(el.attrib[geo])
                if v is None and not el.attrib[geo].strip().endswith("%"):
                    raise Rejected(f"has a <{name}> with an unreadable {geo} value ({el.attrib[geo][:40]}).")
                if v is not None and v < 0:
                    raise Rejected(f"has a <{name}> with a negative {geo}, which is invalid SVG.")
    if count > limits["max_elements"]:
        raise Rejected(f"has {count} elements (limit {limits['max_elements']}). Simplify the artwork.")
    if path_chars > limits["max_path_data_chars"]:
        raise Rejected(f"has {path_chars:,} characters of path data (limit {limits['max_path_data_chars']:,}). "
                       "Simplify the artwork.")
    dupes = sorted(i for i, n in ids.items() if n > 1)
    if dupes:
        raise Rejected(f"uses the same internal id more than once ({', '.join(dupes[:5])}). Re-export the artwork.")
    # Broken internal references
    for el, _p, _d in iter_with_parent(root):
        for attr, value in el.attrib.items():
            targets = [t.strip()[1:] for _q, t in URL_REF_RE.findall(value)]
            if local(attr) == "href":
                targets.append(value.strip()[1:])
            for t in targets:
                if t and t not in ids:
                    raise Rejected(f"refers to #{t}, which doesn't exist in the file (broken reference).")
    if not has_drawable(root):
        raise Rejected("is empty. It has no visible shapes.")


def has_drawable(root) -> bool:
    def walk(el):
        for c in el:
            if not isinstance(c.tag, str):
                continue
            n = local(c.tag)
            if n in NON_RENDERED:
                continue
            if n in DRAWABLE:
                if n == "path" and not c.attrib.get("d", "").strip():
                    continue
                return True
            if walk(c):
                return True
        return False
    return walk(root)


def resolve_viewbox(root: ET.Element, result: AssetResult, limits: dict) -> str:
    vb_raw = root.attrib.get("viewBox")
    if vb_raw is not None:
        vb = parse_viewbox(vb_raw)
        if vb is None:
            raise Rejected(f"has an unreadable viewBox (\"{vb_raw[:60]}\").")
        if vb[2] <= 0 or vb[3] <= 0:
            raise Rejected(f"has a viewBox with zero or negative size (\"{vb_raw}\").")
        if max(vb[2], vb[3]) > limits["max_viewbox_dimension"]:
            raise Rejected(f"has an unusually large viewBox (\"{vb_raw}\"). Check the artboard size.")
        return vb_raw
    w = parse_length(root.attrib.get("width"))
    h = parse_length(root.attrib.get("height"))
    if w and h and w > 0 and h > 0:
        vb = f"0 0 {fmt_num(w)} {fmt_num(h)}"
        result.add("change", f"Added viewBox=\"{vb}\" from the file's own width and height. "
                             "This matches how the file already renders.")
        return vb
    raise Rejected("has no viewBox and no usable pixel width/height, so its coordinate system can't be "
                   "determined without guessing. Re-export with a viewBox (keep the artboard).")


def wrap_effective_root_props(root: ET.Element, result: AssetResult) -> None:
    """The sprite keeps only the root's children. Root-level presentation attributes such as
    fill="none" would be lost. If any shape inherits them, move them onto a <g>."""
    rp = own_props(root)
    if not rp:
        return

    def needs(el, inherited) -> set:
        found = set()
        for c in el:
            if not isinstance(c.tag, str):
                continue
            n = local(c.tag)
            if n in NON_RENDERED and n not in ("clipPath", "mask", "pattern", "marker"):
                continue
            here = {**inherited, **own_props(c)}
            if n in DRAWABLE:
                found |= {k for k in rp if k not in here}
            found |= needs(c, here)
        return found

    used = needs(root, {})
    # opacity/transform on root always affect output.
    used |= {k for k in GROUP_PROPS if k in rp}
    if not used:
        return
    g = ET.Element(f"{{{SVG_NS}}}g", {k: rp[k] for k in sorted(used)})
    g.text = root.text
    for child in list(root):
        root.remove(child)
        g.append(child)
    root.text = "\n"
    g.tail = "\n"
    root.append(g)
    result.add("change", "Moved the root-level style (" + ", ".join(f"{k}={rp[k]}" for k in sorted(used)) +
                         ") onto a group, because the sprite doesn't keep the outer <svg> tag. "
                         "Appearance is unchanged.")


def namespace_ids(root: ET.Element, public_id: str, result: AssetResult) -> None:
    """Give internal ids a per-asset prefix so they can't collide inside the combined sprite.
    Unreferenced ids (editor layer names) are removed."""
    referenced = set()
    for el in root.iter():
        for attr, value in el.attrib.items():
            for _q, t in URL_REF_RE.findall(value):
                referenced.add(t.strip()[1:])
            if local(attr) == "href":
                referenced.add(value.strip()[1:])
    mapping = {}
    dropped = 0
    for el in root.iter():
        if el is root:
            continue
        if "id" in el.attrib:
            old = el.attrib["id"]
            if old in referenced:
                new = old if old.startswith(public_id + "--") else f"{public_id}--{old}"
                mapping[old] = new
                el.attrib["id"] = new
            else:
                del el.attrib["id"]
                dropped += 1
    if mapping:
        for el in root.iter():
            for attr, value in list(el.attrib.items()):
                if local(attr) == "href" and value.strip().startswith("#"):
                    t = value.strip()[1:]
                    if t in mapping:
                        el.attrib[attr] = "#" + mapping[t]
                elif "url(" in value:
                    el.attrib[attr] = URL_REF_RE.sub(
                        lambda m: f"url(#{mapping.get(m.group(2).strip()[1:], m.group(2).strip()[1:])})"
                        if m.group(2).strip().startswith("#") else m.group(0), value)
        changed = {o: n for o, n in mapping.items() if o != n}
        if changed:
            result.add("change", f"Prefixed {len(changed)} internal id(s) with the asset name "
                                 f"(e.g. {next(iter(changed))} → {next(iter(changed.values()))}) "
                                 "so they can't clash with other icons in the sprite.")
    if dropped:
        result.add("change", f"Removed {dropped} unused internal id(s) left by the design tool.")
    if "id" in root.attrib:
        del root.attrib["id"]


def normalize_hex(v: str) -> str | None:
    v = v.strip().lower()
    if re.fullmatch(r"#[0-9a-f]{3}", v):
        return "#" + "".join(c * 2 for c in v[1:])
    if re.fullmatch(r"#[0-9a-f]{6}", v):
        return v
    named = {"black": "#000000", "white": "#ffffff"}
    if v in named:
        return named[v]
    m = re.fullmatch(r"rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)", v)
    if m:
        return "#" + "".join(f"{min(255, int(x)):02x}" for x in m.groups())
    return None


def painted_elements(root):
    """Elements whose colors are visible. Colors inside <clipPath> only define a shape."""
    out = []

    def walk(el):
        if local(el.tag) == "clipPath":
            return
        out.append(el)
        for c in el:
            if isinstance(c.tag, str):
                walk(c)
    walk(root)
    return out


def collect_colors(root) -> tuple[set, bool, bool, bool]:
    """Return (distinct solid colors, uses paint servers, unrecognized color syntax, uses currentColor)."""
    colors, servers, unknown, current = set(), False, False, False
    for el in painted_elements(root):
        values = [(k, el.attrib[k]) for k in COLOR_PROPS if k in el.attrib]
        values += [(k, v) for k, v in parse_style(el.attrib.get("style", "")) if k in COLOR_PROPS]
        for _k, v in values:
            low = v.strip().lower()
            if low == "currentcolor":
                current = True
                continue
            if low in NAMED_COLORS_NONE:
                continue
            if low.startswith("url("):
                servers = True
                continue
            hx = normalize_hex(low)
            if hx:
                colors.add(hx)
            else:
                unknown = True
    return colors, servers, unknown, current


def recolor_mono(root, result: AssetResult, category: str) -> None:
    colors, servers, unknown, current = collect_colors(root)
    if not colors and not servers and not unknown:
        return
    # currentColor plus any fixed color means two tones (e.g. white knockouts): keep both as drawn.
    if servers or unknown or len(colors) > 1 or current:
        desc = []
        if current:
            desc.append("currentColor")
        if colors:
            desc.append(", ".join(sorted(colors)[:6]))
        if servers:
            desc.append("gradients/patterns")
        if unknown:
            desc.append("other color values")
        fixed = ", ".join(sorted(colors)[:6]) or "gradients/other values"
        if current:
            result.add("review", f"Mixes currentColor with fixed color(s) {fixed}. The currentColor parts follow the "
                                 f"color picker; the fixed parts stay as drawn (for example, white knockouts show as "
                                 f"white on a colored background). Confirm this is intended.")
        else:
            result.add("review", f"Multicolor artwork ({'; '.join(desc)}). It's kept exactly as drawn, so it will "
                                 f"show in these fixed colors and won't change with the color picker or hs-* color "
                                 f"classes like other {category}. Confirm this is intended.")
        return
    color = next(iter(colors))
    result.mono_color = color
    for el in painted_elements(root):
        for k in COLOR_PROPS:
            if k in el.attrib and normalize_hex(el.attrib[k]) == color:
                el.attrib[k] = "currentColor"
        if "style" in el.attrib:
            decls = parse_style(el.attrib["style"])
            if any(k in COLOR_PROPS and normalize_hex(v) == color for k, v in decls):
                el.attrib["style"] = ";".join(
                    f"{k}:{'currentColor' if k in COLOR_PROPS and normalize_hex(v) == color else v}" for k, v in decls)
    result.add("change", f"Single-color artwork: replaced {color} with currentColor so it follows the color "
                         f"picker and hs-* color classes like the rest of the library. Shapes are unchanged.")


def apply_legacy_vector_effect(root) -> None:
    for el in root.iter():
        if local(el.tag) in LEGACY_VECTOR_EFFECT_TAGS and ns_of(el.tag) == SVG_NS:
            el.set("vector-effect", "non-scaling-stroke")


def text_review(root, result):
    if any(local(el.tag) in ("text", "tspan", "textPath") for el in root.iter()):
        result.add("review", "Contains live text. It depends on the viewer's installed fonts and may look different "
                             "on other computers. Converting text to outlines is recommended.")


TEXT_CONTENT = {"text", "tspan", "textPath", "title", "desc"}


def collapse_whitespace(root) -> None:
    """Drop whitespace-only text between elements. It never renders outside text elements."""
    for el in root.iter():
        name = local(el.tag)
        if name in TEXT_CONTENT:
            continue
        if el.text is not None and not el.text.strip():
            el.text = None
        for child in el:
            if child.tail is not None and not child.tail.strip():
                child.tail = None


def geometry_fingerprint(root) -> list[int]:
    nums = []
    for el in root.iter():
        for k in ("d", "points", "x", "y", "width", "height", "cx", "cy", "r", "rx", "ry", "x1", "y1", "x2", "y2"):
            if k in el.attrib:
                nums.extend(int(round(float(n))) for n in NUMBER_RE.findall(el.attrib[k])[:2000])
    return nums


def process(raw: bytes, result: AssetResult, cat_cfg: dict, limits: dict) -> None:
    """Validate + normalize in place. Populates result.root (normalized) or error findings."""
    if len(raw) > limits["max_file_bytes"]:
        result.add("error", f"File is {len(raw) / 1024:.0f} KB (limit {limits['max_file_bytes'] // 1024} KB). "
                            "Simplify the artwork or remove embedded data.")
        return
    if not raw.strip():
        result.add("error", "File is empty.")
        return
    root = safe_parse(raw, result)
    if root is None:
        return
    try:
        reject_dangerous_anywhere(root)
        strip_editor_content(root, result)
        validate_content(root, result, limits)
        result.original_sanitized = ET.tostring(root, encoding="utf-8", xml_declaration=True)
        result.view_box = resolve_viewbox(root, result, limits)
        result.geometry = geometry_fingerprint(root)
        if cat_cfg.get("in_sprite"):
            wrap_effective_root_props(root, result)
            namespace_ids(root, result.public_id or "asset", result)
            if cat_cfg.get("recolor") == "currentColor":
                recolor_mono(root, result, result.folder)
            text_review(root, result)
            if cat_cfg.get("non_scaling_stroke"):
                apply_legacy_vector_effect(root)
            collapse_whitespace(root)
    except Rejected as e:
        result.add("error", f"The file {e}")
        result.root = None
        return
    result.root = root
