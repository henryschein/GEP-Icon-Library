/* GEP Icon Library search engine. No dependencies; runs in the browser and in Node (tests).

   Ranking, per query word:
     exact word 1.0 · synonym 0.7 · word prefix 0.75 · inside a word 0.45 · typo (1–2 edits) 0.4
   multiplied by where the word was found:
     name 10 · human tag 8 · AI tag 6 · AI synonym 5 · category 5 · collection 4 · AI description 2
   Every query word must match (AND). If nothing matches every word, results that match some words
   are returned instead (mode "any"), and a "did you mean" correction is offered for unknown words.
   Syntax: "quoted phrase" must appear as written; -word excludes. */
(function (root) {
    'use strict';

    const STOP = new Set(['a', 'an', 'and', 'the', 'of', 'for', 'with', 'in', 'on', 'to', 'by', 'at', 'icon', 'icons',
        'pictograph', 'pictographs', 'image', 'symbol']);
    const W = { name: 10, tag: 8, aiTag: 6, aiSyn: 5, category: 5, group: 4, desc: 2 };

    function fold(s) {
        return String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ');
    }

    // "Dental_X-Ray-Pano" -> ["dental", "x", "ray", "pano"]; "BonePlate" -> ["bone", "plate"]
    function words(s) {
        return fold(s).replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()
            .split(/[^a-z0-9£€$]+/).filter(Boolean);
    }

    function stem(w) {
        if (w.length <= 3 || /\d/.test(w)) return w;
        if (w.endsWith('ies') && w.length > 4) return w.slice(0, -3) + 'y';
        if (w.endsWith('sses')) return w.slice(0, -2);
        if (/(?:ch|sh|x|z|ss)es$/.test(w)) return w.slice(0, -2);
        if (w.endsWith('ing') && w.length > 5) return w.slice(0, -3);
        if (w.endsWith('ed') && w.length > 4 && !w.endsWith('eed')) return w.slice(0, -2);
        if (w.endsWith('s') && !/(?:ss|us|is|os)$/.test(w)) return w.slice(0, -1);
        return w;
    }

    // Damerau–Levenshtein (optimal string alignment) with an early exit above `max`.
    function editDistance(a, b, max) {
        if (Math.abs(a.length - b.length) > max) return max + 1;
        const m = a.length, n = b.length;
        let prev2 = null, prev = Array.from({ length: n + 1 }, (_, j) => j);
        for (let i = 1; i <= m; i++) {
            const cur = [i];
            let rowMin = i;
            for (let j = 1; j <= n; j++) {
                const cost = a[i - 1] === b[j - 1] ? 0 : 1;
                let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
                if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
                cur.push(v);
                if (v < rowMin) rowMin = v;
            }
            if (rowMin > max) return max + 1;
            prev2 = prev; prev = cur;
        }
        return prev[n];
    }

    // Collection = the part of the id before the first underscore ("Dental", "Business-Concepts").
    function groupOf(item) {
        if (item.type === 'tabler') return '';
        const i = item.id.indexOf('_');
        return i > 0 ? item.id.slice(0, i) : '';
    }

    function displayName(item) {
        if (item.type === 'tabler') return item.id.replace(/^tabler-/, '').replace(/-/g, ' ');
        const g = groupOf(item);
        return (g ? item.id.slice(g.length + 1) : item.id).replace(/[_-]+/g, ' ');
    }

    /* items: [{id, type, ...}]; data: {tags: {id: {tags, categories}}, ai: {id: {...}}, synonyms: [[...]]} */
    function createIndex(items, data = {}) {
        const tags = data.tags || {}, ai = data.ai || {};
        const vocab = new Map();      // stem -> {post: Map(itemIdx -> weight), df, word}
        const docs = [];
        const add = (stemmed, word, i, w) => {
            let e = vocab.get(stemmed);
            if (!e) { e = { post: new Map(), word }; vocab.set(stemmed, e); }
            if ((e.post.get(i) || 0) < w) e.post.set(i, w);
        };
        items.forEach((item, i) => {
            const t = tags[item.id] || {}, a = ai[item.id] || {};
            const group = groupOf(item);
            const name = displayName(item);
            const fields = [
                [words(name).filter(w => w !== 'tabler'), W.name],
                [words(group), W.group],
                [(t.tags || []).flatMap(words), W.tag],
                [(t.categories || []).flatMap(words), W.category],
                [(a.tags || []).flatMap(words), W.aiTag],
                [(a.synonyms || []).flatMap(words), W.aiSyn],
                [(a.categories || []).flatMap(words), W.category],
                [words(a.description).filter(w => !STOP.has(w)), W.desc],
            ];
            for (const [ws, w] of fields) {
                for (let k = 0; k < ws.length; k++) {
                    add(stem(ws[k]), ws[k], i, w);
                    // Joined pairs, so "xray" finds "x-ray" and "toothpaste" finds "tooth paste".
                    if (w >= W.aiTag && k + 1 < ws.length) add(stem(ws[k] + ws[k + 1]), ws[k] + ws[k + 1], i, w * 0.9);
                }
            }
            docs.push({
                item, name, group,
                text: ' ' + [name, group, ...(t.tags || []), ...(a.tags || []), ...(a.synonyms || []), a.description || '']
                    .map(s => fold(s).toLowerCase().replace(/[^a-z0-9£€$]+/g, ' ')).join(' ') + ' ',
                tags: [...new Set([...(t.tags || []), ...(a.tags || [])].map(s => String(s).toLowerCase()))],
                categories: [...new Set([...(t.categories || []), ...(t.categories && t.categories.length ? [] : (a.categories || []))])],
                tagged: !!(t.tags && t.tags.length),
            });
        });
        for (const e of vocab.values()) e.df = e.post.size;

        const syn = new Map();        // stem -> Set(stem)
        for (const group of data.synonyms || []) {
            const stems = group.filter(term => !/\s/.test(term)).map(term => stem(words(term).join('')));
            for (const s of stems) {
                if (!syn.has(s)) syn.set(s, new Set());
                for (const o of stems) if (o !== s) syn.get(s).add(o);
            }
        }
        return { docs, vocab, syn, size: items.length };
    }

    function parseQuery(q) {
        const phrases = [], exclude = [], terms = [];
        const rest = fold(q).replace(/"([^"]+)"/g, (_, p) => { const w = words(p); if (w.length) phrases.push(w.join(' ')); return ' '; });
        for (const raw of rest.split(/\s+/).filter(Boolean)) {
            if (raw.startsWith('-') && raw.length > 1) { words(raw.slice(1)).forEach(w => exclude.push(stem(w))); continue; }
            for (const w of words(raw)) if (!STOP.has(w)) terms.push(w);
        }
        // Phrase words also count as terms, so phrases rank like normal words too.
        for (const p of phrases) for (const w of p.split(' ')) if (!STOP.has(w)) terms.push(w);
        return { terms: [...new Set(terms)], phrases, exclude };
    }

    // item index -> best score for one query word. Typo matching is a fallback: it only runs when
    // the word matches nothing as typed, so "gloves" never pulls in "globe".
    function scoreTerm(index, term, allowed) {
        const t = stem(term);
        const syns = index.syn.get(t);
        const maxEdits = t.length >= 7 ? 2 : t.length >= 5 ? 1 : 0;
        const run = (fuzzy) => {
            const out = new Map();
            for (const [tok, e] of index.vocab) {
                let m = 0;
                if (!fuzzy) {
                    if (tok === t) m = 1;
                    else if (syns && syns.has(tok)) m = 0.7;
                    else if (t.length >= 2 && tok.startsWith(t)) m = 0.75;
                    else if (t.length >= 4 && tok.includes(t)) m = 0.45;
                } else if (editDistance(tok, t, maxEdits) <= maxEdits) m = 0.4;
                if (!m) continue;
                for (const [i, w] of e.post) {
                    if (allowed && !allowed[i]) continue;
                    const s = m * w;
                    if ((out.get(i) || 0) < s) out.set(i, s);
                }
            }
            return out;
        };
        const exact = run(false);
        if (exact.size || !maxEdits) return exact;
        const close = run(true);
        close.fuzzy = close.size > 0;
        return close;
    }

    function correct(index, term, allowed) {
        const t = stem(term);
        let best = null;
        for (const [tok, e] of index.vocab) {
            if (tok === t || tok.length < 3) continue;
            const d = editDistance(tok, t, 2);
            if (d > 2) continue;
            let df = 0;
            for (const i of e.post.keys()) if (!allowed || allowed[i]) df++;
            if (!df) continue;
            const rank = d * 1000 - df;
            if (!best || rank < best.rank) best = { rank, word: e.word };
        }
        return best && best.word;
    }

    /* Returns {hits: [{i, score}], mode: 'all'|'any'|'browse', suggestion, terms} */
    function search(index, query, allowed) {
        const { terms, phrases, exclude } = parseQuery(query);
        const n = index.docs.length;
        const inScope = i => !allowed || allowed[i];
        if (!terms.length && !phrases.length) {
            const hits = [];
            for (let i = 0; i < n; i++) if (inScope(i) && !excluded(i)) hits.push({ i, score: 0 });
            return { hits, mode: 'browse', terms };
        }
        function excluded(i) {
            if (!exclude.length) return false;
            for (const x of exclude) { const e = index.vocab.get(x); if (e && e.post.has(i)) return true; }
            return false;
        }
        const perTerm = terms.map(t => scoreTerm(index, t, allowed));
        const total = new Map(), matched = new Map();
        perTerm.forEach(m => m.forEach((s, i) => { total.set(i, (total.get(i) || 0) + s); matched.set(i, (matched.get(i) || 0) + 1); }));
        const q = ' ' + words(query.replace(/(^|\s)-\S+/g, ' ')).join(' ') + ' ';
        const bonus = (i) => {
            const d = index.docs[i];
            let b = 0;
            const name = ' ' + words(d.name).join(' ') + ' ';
            if (!q.trim()) return 0;
            if (name === q) b += 20;                         // the name is exactly the query
            else if (name.startsWith(q)) b += 14;             // the name starts with it
            else if (name.includes(q)) b += 10;               // the name contains it as whole words
            return b;
        };
        const phraseOk = i => phrases.every(p => index.docs[i].text.includes(' ' + p + ' '));
        let hits = [];
        for (const [i, s] of total) {
            if (matched.get(i) === terms.length && phraseOk(i) && !excluded(i)) hits.push({ i, score: s + bonus(i) });
        }
        let mode = 'all';
        if (!hits.length && terms.length > 1) {
            mode = 'any';
            for (const [i, s] of total) {
                if (phraseOk(i) && !excluded(i)) hits.push({ i, score: s * matched.get(i) / terms.length + bonus(i) });
            }
        }
        // Ties: shorter names first ("arrow left" before "arrow autofit content"), then A–Z.
        hits.sort((a, b) => b.score - a.score || index.docs[a.i].name.length - index.docs[b.i].name.length ||
            index.docs[a.i].name.localeCompare(index.docs[b.i].name));
        let suggestion = null;
        const unknown = terms.filter((t, k) => perTerm[k].size === 0);
        if (unknown.length && (mode === 'any' || !hits.length)) {
            const fixed = terms.map(t => (unknown.includes(t) && correct(index, t, allowed)) || t);
            if (fixed.join(' ') !== terms.join(' ')) suggestion = fixed.join(' ');
        }
        const fuzzy = terms.filter((t, k) => perTerm[k].fuzzy);
        return { hits, mode, suggestion, terms, fuzzy };
    }

    // Most common tags among the top results, excluding words already searched for.
    function relatedTags(index, hits, terms, limit = 8) {
        const seen = new Set(terms.map(stem));
        const counts = new Map();
        for (const h of hits.slice(0, 60)) {
            for (const tag of index.docs[h.i].tags) {
                const ws = words(tag);
                if (!ws.length || ws.some(w => seen.has(stem(w)))) continue;
                counts.set(tag, (counts.get(tag) || 0) + 1);
            }
        }
        return [...counts].filter(([, c]) => c > 1 && c < hits.length)
            .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit).map(([t]) => t);
    }

    const api = { createIndex, search, relatedTags, parseQuery, words, stem, editDistance, groupOf, displayName };
    root.GEPSearch = api;
    if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
