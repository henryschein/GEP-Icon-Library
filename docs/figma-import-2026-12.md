# Figma pictograph import: December 2026

Source: the four `Pictographs - ICONS (Copy)*.zip` exports in `new-icons/` (501 SVGs).
Tool: `python python/import_figma.py new-icons --plan <plan.json> --visual --decisions docs/figma-import-decisions.json`, then `--apply`.

| Result | Count |
|---|---|
| Added to `svg/pictographs/` | 175 |
| Already in the library (same name or same artwork) | 310 |
| Duplicates inside the export (same artwork under two names/categories) | 17 |

## What the cleanup changed

- Removed Figma's white artboard background where present.
- Converted the near-black ink (`#363636` and similar) to `currentColor`, so icons follow the color picker and `hs-*` classes.
- Set stroke widths of 1.4, 1.45 and 2 to the library standard **1.5**. Strokes render with `non-scaling-stroke` in the sprite like every other pictograph.
- Kept everything else as drawn. The build then validated and normalized each file like any upload.

## Needs a designer's eye

- **79 added icons are filled outlines** (strokes were expanded to shapes in Figma). They recolor correctly, but their line weight scales with icon size instead of staying 1.5 px like stroke-based pictographs. Re-exporting them with live strokes from Figma would make them consistent.
- **7 added icons mix strokes and filled outlines.**
- **4 icons keep white knockout shapes** (Dental_X-Ray-Pano, Medical_Lab-Supplies, Medical_Minor-Procedure-kits, Medical_Urology-Supplies). They show white on colored backgrounds. The build flags them as *Needs review*.
- `Product-Categories_Smilers-Grey` and `Business_Practice-Pink` keep the color word from their Figma file names, but they recolor like any other icon.
- `Dental_X-Rray-Pano` was renamed `Dental_X-Ray-Pano` (Figma typo). Public ids are permanent, so it was fixed before publishing.

## Added

`Business_Approval`, `Business_Clinicians-Choice-Dual-Force`, `Business_Credit-Finance-Euro`, `Business_Credit-Finance-UK`, `Business_Dashboard-Budget-Management`, `Business_Dashboard-My-Lists-and-Favourites`, `Business_Dashboard-My-Organisation`, `Business_Dashboard-My-Reports`, `Business_Dashboard-Order-from-History`, `Business_Dashboard-Settings-and-Preferences`, `Business_Dashboard-Statements-and-Payments`, `Business_Dashboard-User-Guide`, `Business_Date-and-Time`, `Business_Design-Studio`, `Business_Direct-Debit-EU`, `Business_Direct-Debit-UK`, `Business_Direct-Debit-US`, `Business_Equipment-Financing-EU`, `Business_Equipment-Financing-UK`, `Business_Field-Sales-Consultant`, `Business_Finance-Packages-UK`, `Business_Flyers-Catalogs`, `Business_Hands-on-Experience`, `Business_Local-Events`, `Business_Online-Demos`, `Business_Practice-Green`, `Business_Practice-Management-Software`, `Business_Practice-Pink`, `Business_Practice-Sales-and-Valuations-EU`, `Business_Practice-Sales-and-Valuations-UK`, `Business_Practice-Start-up-Financing`, `Business_Price-Check`, `Business_Product-Search`, `Business_Property-Design`, `Business_Recruitment`, `Business_Recruitment-2`, `Business_Requests`, `Business_Resources`, `Business_Sales-UK`, `Business_Site-Administrator`, `Business_SunSchein`, `Business_Unlock-Savings`, `Corporate_Web-Price-Specials`, `Dental_3D-Imaging`, `Dental_3D-Printing-PP`, `Dental_Aligners`, `Dental_Aligners-2`, `Dental_Articulators`, `Dental_Bite-Corrector`, `Dental_Bonding-Agents`, `Dental_Brackets`, `Dental_Disposables`, `Dental_Education-Patient`, `Dental_Elastomerics`, `Dental_Emergency-Products`, `Dental_Endodontic`, `Dental_Equipment-Technology`, `Dental_Finishing-Polishing`, `Dental_Handpieces`, `Dental_Lab-Products`, `Dental_Medical-Diagnostics-Emergency`, `Dental_Milling`, `Dental_Office-Management-Supplies`, `Dental_Oral-Hygiene`, `Dental_Patient-Monitoring`, `Dental_Porcelain`, `Dental_Post-Production`, `Dental_Practice-Marketing`, `Dental_Rotary-Kits`, `Dental_Sterilizer`, `Dental_Surgical-Implants`, `Dental_Sustainable-Equipment`, `Dental_Tooth-Paste`, `Dental_Wax`, `Dental_Wipes`, `Dental_X-Ray-Pano`, `HS-Cares_Access-to-Care`, `HS-Cares_Empowering-Health-Care-Professionals`, `HS-Cares_Promoting-Holistic-Health-Care`, `Medical_Aesthetics`, `Medical_Analyzer`, `Medical_Athletics-Schools`, `Medical_Bowel-Gastric-Management`, `Medical_Care-Settings`, `Medical_Carts`, `Medical_Casting-Splinting-Surgical`, `Medical_Chemical-Solutions`, `Medical_Clinical-Analyzers`, `Medical_Cold-Storage`, `Medical_Custom-Procedure-kits`, `Medical_Cytology-History`, `Medical_Diagnostic-Procedure-Kits`, `Medical_Diagnostic-Tools`, `Medical_ENT`, `Medical_Electrodes`, `Medical_Garments-Apparel`, `Medical_Gynecology`, `Medical_Home-Health`, `Medical_Hypodermics`, `Medical_IV-Irrigation`, `Medical_Instruments-Medical`, `Medical_LIS`, `Medical_Lab-Supplies`, `Medical_Lighting`, `Medical_Med-Diagnostic-Emergency`, `Medical_Med-Surg-Supplies`, `Medical_Medical-Equipment`, `Medical_Minor-Procedure-kits`, `Medical_OR-Basics`, `Medical_OR-Procedure-Kits`, `Medical_Orthotics`, `Medical_Pandemic-Preparedness`, `Medical_Pharma-Supplies`, `Medical_Physical-Therapy`, `Medical_Practice-Marketing`, `Medical_Proficiency-Testing`, `Medical_Respiratory`, `Medical_Screen`, `Medical_Specialties`, `Medical_Stat-Kits`, `Medical_Surgical-Gloves`, `Medical_Surgical-Instruments`, `Medical_Tables-Stools`, `Medical_Telehealth`, `Medical_Ultrasound`, `Medical_Urology-Supplies`, `Medical_Wound-Closure`, `Product-Categories_Acclean`, `Product-Categories_Air-Abrasion-Units`, `Product-Categories_Anaesthetics-and-Needles`, `Product-Categories_Articulating`, `Product-Categories_Articulators`, `Product-Categories_BPM`, `Product-Categories_Biohorizons`, `Product-Categories_Bite-Registration-Material`, `Product-Categories_Cements-and-Liners`, `Product-Categories_Clinicians-Choice`, `Product-Categories_Containers`, `Product-Categories_Curing-Lights-2`, `Product-Categories_Decontamination-Equipment`, `Product-Categories_Disclosing-Products`, `Product-Categories_Disposable-Essentials`, `Product-Categories_Disposables-Essentials`, `Product-Categories_Endo-Equipment`, `Product-Categories_Finishing-and-Polishing`, `Product-Categories_Gynaecology`, `Product-Categories_HS-Brand`, `Product-Categories_Implants`, `Product-Categories_Isolite`, `Product-Categories_Ivoclar`, `Product-Categories_Kerr`, `Product-Categories_Laboratory`, `Product-Categories_Magnifiers-Loupes`, `Product-Categories_Optident`, `Product-Categories_Orthodontics`, `Product-Categories_Preventive-Whitening`, `Product-Categories_Prophy-Units-Inserts`, `Product-Categories_Recliners`, `Product-Categories_Restorative-Orthodontic`, `Product-Categories_Retraction-Materials`, `Product-Categories_Reveal-Starter`, `Product-Categories_SDI`, `Product-Categories_Silicone`, `Product-Categories_Smilers-Grey`, `Product-Categories_Solventum`, `Product-Categories_Sonic-Units-and-Inserts`, `Product-Categories_Spares-Accessories`, `Product-Categories_Specimen-Cups`, `Product-Categories_Surgical`, `Product-Categories_White-Dental-Beauty`, `Product-Categories_Winged-Sets`, `Product-Categories_X-Ray`, `Solutions_Operational-Solutions`, `Solutions_Operational-Solutions-1`, `Team-Schein-Values_Open-Communication`

## Not added: already in the library

Figma name → existing id. The Figma names could be added as search tags in the Tag Manager.

| Figma export | Existing id | Why |
|---|---|---|
| Business/110 Volt Outlet.svg | `Business_110` | looks the same as Business_110 (100%) |
| Business/220 Volt Outlet.svg | `Business_220` | looks the same as Business_220 (99%) |
| Business/24-7.svg | `Business_24-7` | name matches an existing pictograph |
| Business/Administration.svg | `Business_Administration` | name matches an existing pictograph |
| Business/Barcode.svg | `Business_Barcode` | name matches an existing pictograph |
| Business/Business.svg | `Business_Business` | name matches an existing pictograph |
| Business/Business Education Compliance.svg | `Business_Education-Compliance` | name matches an existing pictograph |
| Business/Business Solutions.svg | `Business_Solutions, Solutions_Business-Solutions` | name matches an existing pictograph |
| Business/Business Strategy.svg | `Business_Business-Strategy` | name matches an existing pictograph |
| Business/CDT Coding Support.svg | `Business_CDT-Coding-Support` | name matches an existing pictograph |
| Business/Cabinetry.svg | `Product-Categories_Cabinetry` | name matches an existing pictograph |
| Business/Care Admired.svg | `Business_Care-Admired` | name matches an existing pictograph |
| Business/Centers.svg | `Business_Centers` | name matches an existing pictograph |
| Business/Clean Water Club.svg | `Product-Categories_Water-Cleaning` | looks the same as Product-Categories_Water-Cleaning (100%) |
| Business/Clinical Solutions.svg | `Solutions_Clinical-Solutions` | name matches an existing pictograph |
| Business/Code of Ethics.svg | `Business_Code-of-Ethics` | name matches an existing pictograph |
| Business/Collaboration.svg | `Business_Collaboration` | name matches an existing pictograph |
| Business/Community.svg | `Business_Community` | name matches an existing pictograph |
| Business/Compliance.svg | `Business_Compliance` | name matches an existing pictograph |
| Business/Continuing Education.svg | `Business_Education` | decision: same artwork, reviewed by eye |
| Business/Controlled Substance.svg | `Business_Controlled-Substance` | name matches an existing pictograph |
| Business/Corporate.svg | `Business_Corporate` | name matches an existing pictograph |
| Business/Cost Euro.svg | `Business_Cost-Euro` | name matches an existing pictograph |
| Business/Cost UK.svg | `Business_Cost-UK` | name matches an existing pictograph |
| Business/Cost US.svg | `Business_Cost-US` | name matches an existing pictograph |
| Business/Countries.svg | `Business_Countries` | name matches an existing pictograph |
| Business/Credit Finance US.svg | `Business_Financial` | decision: same artwork, reviewed by eye |
| Business/Customer Service.svg | `Business_Customer-Service` | name matches an existing pictograph |
| Business/Customer Success.svg | `Business_Business-Strategy` | looks the same as Business_Business-Strategy (100%) |
| Business/Customers.svg | `Business_Customers` | name matches an existing pictograph |
| Business/Delivery Blue 294 Tint 4.svg | `Business_Shipping` | looks the same as Business_Shipping (100%) |
| Business/Demo.svg | `Corporate_Training` | decision: same artwork, reviewed by eye |
| Business/Dental Billing.svg | `Dental_Billing` | name matches an existing pictograph |
| Business/Dental Equipment.svg | `Dental_Equipment` | name matches an existing pictograph |
| Business/Digital Dentistry.svg | `Product-Categories_Digital-Dentistry` | name matches an existing pictograph |
| Business/Disaster Preparedness.svg | `Business_Disaster-Preparedness` | name matches an existing pictograph |
| Business/Distribution.svg | `Business_Distribution` | name matches an existing pictograph |
| Business/Distribution Centers.svg | `Business_Distribution-Centers` | name matches an existing pictograph |
| Business/E-Books.svg | `Business_Education` | decision: same artwork, reviewed by eye |
| Business/E-Commerce.svg | `Business_Ecommerce` | name matches an existing pictograph |
| Business/Education.svg | `Business_Education` | name matches an existing pictograph |
| Business/Engagement.svg | `Business_Engagement` | name matches an existing pictograph |
| Business/Environment.svg | `Business_Environment` | name matches an existing pictograph |
| Business/Equipment Maintenance.svg | `Service-First_Preventive-Maintenance` | decision: same artwork, reviewed by eye |
| Business/Fasttrack.svg | `Business_Shipping` | looks the same as Business_Shipping (100%) |
| Business/Fee Analysis.svg | `Business_Fee-Analysis` | name matches an existing pictograph |
| Business/Financial.svg | `Business_Financial` | name matches an existing pictograph |
| Business/Financial Solutions.svg | `Solutions_Financial-Solutions` | name matches an existing pictograph |
| Business/Forms.svg | `Business_Forms` | name matches an existing pictograph |
| Business/Fulfillment.svg | `Business_Fulfillment` | name matches an existing pictograph |
| Business/Gains.svg | `Business_Business-Strategy` | looks the same as Business_Business-Strategy (100%) |
| Business/Gems.svg | `Business_Gems` | name matches an existing pictograph |
| Business/Global.svg | `Business_Global` | name matches an existing pictograph |
| Business/Global Logistics.svg | `Business_Global-Logistics` | name matches an existing pictograph |
| Business/Global Supplier.svg | `Business_Global-Supplier` | name matches an existing pictograph |
| Business/Goal Target.svg | `Business_Goal-Target` | name matches an existing pictograph |
| Business/Governance.svg | `Business_Governance` | name matches an existing pictograph |
| Business/Handshake Partner.svg | `Business_Handshake-Partner` | name matches an existing pictograph |
| Business/Installation.svg | `Business_Installation` | name matches an existing pictograph |
| Business/Inventory Management.svg | `Business_Inventory-Management` | name matches an existing pictograph |
| Business/Leadership Featured.svg | `Business_Leadership-Featured` | name matches an existing pictograph |
| Business/Marketplace.svg | `Business_Marketplace` | name matches an existing pictograph |
| Business/Negotiation Optimization.svg | `Business_Natural-Disasters-72` | decision: same artwork, reviewed by eye |
| Business/Order Tracking.svg | `Business_Order-Tracking` | name matches an existing pictograph |
| Business/Partnership Community.svg | `Business_Handshake-Partner` | decision: same artwork, reviewed by eye |
| Business/Practice Sales Transitions.svg | `Business_Handshake-Partner` | decision: same artwork, reviewed by eye |
| Business/Presenter.svg | `Business_Presenter` | name matches an existing pictograph |
| Business/Private Brand.svg | `Business_Private-Brand` | name matches an existing pictograph |
| Business/Product Dental.svg | `Business_Product-Dental` | name matches an existing pictograph |
| Business/Product Medical.svg | `Business_Product-Medical` | name matches an existing pictograph |
| Business/Product Medical Dental.svg | `Business_Product-Dental-Medical` | decision: same artwork, reviewed by eye |
| Business/Product Shipped.svg | `Business_Products-Shipped` | name matches an existing pictograph |
| Business/Progress.svg | `Business_Progress` | name matches an existing pictograph |
| Business/Promotions.svg | `Product-Categories_Promotions` | name matches an existing pictograph |
| Business/Proposal Summary.svg | `Business_Proposal-Summary` | name matches an existing pictograph |
| Business/Quality Management.svg | `Business_Quality-Management` | name matches an existing pictograph |
| Business/Rebates.svg | `Business_Rebates` | name matches an existing pictograph |
| Business/Repair.svg | `Business_Repair` | name matches an existing pictograph |
| Business/Repair Service.svg | `Business_Repair-Services, Product-Categories_Repair-Service` | name matches an existing pictograph |
| Business/Resource Sustainability.svg | `Business_Resource-Sustainability` | name matches an existing pictograph |
| Business/Sales US.svg | `Business_Economical` | decision: same artwork, reviewed by eye |
| Business/Savings.svg | `Business_Savings` | name matches an existing pictograph |
| Business/Service Contracts.svg | `Service-First_Preventive-Maintenance` | decision: same artwork, reviewed by eye |
| Business/Shareholder Stakeholder.svg | `Business_Shareholder-Stakeholder` | name matches an existing pictograph |
| Business/Shipping.svg | `Business_Shipping` | name matches an existing pictograph |
| Business/Society.svg | `Business_Customers` | looks the same as Business_Customers (100%) |
| Business/Solutions.svg | `Business_Solutions` | name matches an existing pictograph |
| Business/Strategic Planning.svg | `Marketing_Marketing` | looks the same as Marketing_Marketing (100%) |
| Business/Success.svg | `Business_Success` | name matches an existing pictograph |
| Business/Suppliers.svg | `Business_Suppliers` | name matches an existing pictograph |
| Business/Support.svg | `Business_Support` | name matches an existing pictograph |
| Business/Talent.svg | `Business_Talent` | name matches an existing pictograph |
| Business/Talent Acquisition.svg | `Business_Talent-Acquisition` | name matches an existing pictograph |
| Business/Team.svg | `Business_Team` | name matches an existing pictograph |
| Business/Team Schein Member.svg | `Business_Team-Schein-Member` | name matches an existing pictograph |
| Business/Teamwork.svg | `Business_Teamwork` | name matches an existing pictograph |
| Business/Technical Services.svg | `Business_Technical-Services` | name matches an existing pictograph |
| Business/Technology.svg | `Business_Technology` | name matches an existing pictograph |
| Business/TeleSales.svg | `Business_TeleSales` | name matches an existing pictograph |
| Business/Temperature Control.svg | `Business_Temperature-Control` | name matches an existing pictograph |
| Business/Traceability.svg | `Business_Traceability` | name matches an existing pictograph |
| Business/Training.svg | `Business_Training` | name matches an existing pictograph |
| Business/Warehouse.svg | `Business_Warehouse` | name matches an existing pictograph |
| Business/Warranty.svg | `Business_Warranty` | name matches an existing pictograph |
| Business/Website.svg | `Business_Website` | name matches an existing pictograph |
| Business/Whats New.svg | `Business_Whats-New` | name matches an existing pictograph |
| Business/Years in Business.svg | `Business_Years-in-Business` | name matches an existing pictograph |
| Corporate/Admired Honor.svg | `Corporate_Admired-Honor` | name matches an existing pictograph |
| Corporate/Centers.svg | `Corporate_Centers` | name matches an existing pictograph |
| Corporate/Citizenship.svg | `HS-Cares_Corporate-Citizenship, Team-Schein-Values_Corporate-Citizenship` | name matches an existing pictograph |
| Corporate/Fortune 500.svg | `Corporate_Fortune-500` | name matches an existing pictograph |
| Corporate/Partners.svg | `Business_Handshake-Partner` | decision: same artwork, reviewed by eye |
| Corporate/Team Schein Member.svg | `Corporate_Team-Schein-Member` | name matches an existing pictograph |
| Corporate/WW Business Standards.svg | `Business_Worldwide-Business-Standards` | decision: same artwork, reviewed by eye |
| Dental/3D Printing.svg | `Product-Categories_Laboratory-Lab-Vision` | decision: same artwork, reviewed by eye |
| Dental/3D Software.svg | `Product-Categories_Digital-Dentistry` | looks the same as Product-Categories_Digital-Dentistry (100%) |
| Dental/Acrylics.svg | `Product-Categories_Acrylics` | name matches an existing pictograph |
| Dental/Alloys.svg | `Product-Categories_Alloys` | name matches an existing pictograph |
| Dental/Anesthetics.svg | `Product-Categories_Anesthetics` | name matches an existing pictograph |
| Dental/Apparel Uniform Clothing.svg | `Product-Categories_Apparel-Uniform-Clothing` | name matches an existing pictograph |
| Dental/Bur Blocks.svg | `Dental_Bur-Blocks` | name matches an existing pictograph |
| Dental/Burs Carbide.svg | `Dental_Burs-Carbide` | name matches an existing pictograph |
| Dental/Burs Diamond.svg | `Dental_Burs-Diamond` | name matches an existing pictograph |
| Dental/Burs Steel.svg | `Dental_Burs-Steel` | name matches an existing pictograph |
| Dental/Cad-Cam.svg | `Product-Categories_CADCAM` | name matches an existing pictograph |
| Dental/Cad-Cam Block.svg | `Product-Categories_CADCAM` | looks the same as Product-Categories_CADCAM (100%) |
| Dental/Crown & Bridge.svg | `Product-Categories_Crown-Bridge` | name matches an existing pictograph |
| Dental/Diamond Discs.svg | `Dental_Discs-Diamond` | looks the same as Dental_Discs-Diamond (100%) |
| Dental/Endodontic File.svg | `Product-Categories_Obturation` | decision: same artwork, reviewed by eye |
| Dental/Equipment.svg | `Dental_Equipment` | name matches an existing pictograph |
| Dental/Equipment Parts & Accessories.svg | `ThriveLive_Clinical-and-Technology` | decision: same artwork, reviewed by eye |
| Dental/Evacuation Products.svg | `Product-Categories_Evacuation-Products` | name matches an existing pictograph |
| Dental/Gloves.svg | `Medical_Gloves` | name matches an existing pictograph |
| Dental/Health & Beauty.svg | `Product-Categories_Health-Beauty` | name matches an existing pictograph |
| Dental/Impression Material.svg | `Product-Categories_Impression-Material` | name matches an existing pictograph |
| Dental/Impression Tray.svg | `Product-Categories_Impression-Tray` | name matches an existing pictograph |
| Dental/Infection Control.svg | `Product-Categories_Infection-Control` | name matches an existing pictograph |
| Dental/Instruments.svg | `Product-Categories_Instruments` | name matches an existing pictograph |
| Dental/Intraoral Scanner.svg | `Product-Categories_Scanner` | looks the same as Product-Categories_Scanner (100%) |
| Dental/Masks.svg | `Product-Categories_Mask` | name matches an existing pictograph |
| Dental/Matrix Material.svg | `Product-Categories_Matrix-Material` | name matches an existing pictograph |
| Dental/Misc.svg | `Product-Categories_Dental-Misc` | name matches an existing pictograph |
| Dental/PPE.svg | `Product-Categories_PPE` | name matches an existing pictograph |
| Dental/Patient Portal.svg | `Product-Categories_Smart-Devices` | looks the same as Product-Categories_Smart-Devices (99%) |
| Dental/Patient Team Education.svg | `Dental_Patient-Team-Education` | name matches an existing pictograph |
| Dental/Pharmaceuticals.svg | `Product-Categories_Pharmaceuticals` | name matches an existing pictograph |
| Dental/Preventative.svg | `Product-Categories_Preventative` | name matches an existing pictograph |
| Dental/Prophy.svg | `Product-Categories_Prophy-Angle` | looks the same as Product-Categories_Prophy-Angle (100%) |
| Dental/Restorative Cosmetic.svg | `Product-Categories_Restorative-Cosmetic` | name matches an existing pictograph |
| Dental/Retraction.svg | `Product-Categories_Characterization` | decision: same artwork, reviewed by eye |
| Dental/Rubber Dam.svg | `Product-Categories_Rubber-Dam` | name matches an existing pictograph |
| Dental/Small Equipment.svg | `Product-Categories_Small-Equipment` | name matches an existing pictograph |
| Dental/Stool.svg | `Dental_Stool` | name matches an existing pictograph |
| Dental/Syringe.svg | `Product-Categories_Syringe, Product-Categories_Syringes` | name matches an existing pictograph |
| Dental/Vacuum.svg | `Product-Categories_Milling-Accessories` | decision: same artwork, reviewed by eye |
| Dental/X-Rray Digital.svg | `ThriveLive_Software-Training` | decision: same artwork, reviewed by eye |
| HS Cares/Advancing Health Equity.svg | `HS-Cares_Advancing-Health-Equity` | name matches an existing pictograph |
| HS Cares/Disaster Preparedness.svg | `Business_Disaster-Preparedness` | name matches an existing pictograph |
| HS Cares/Supply Chain Resilience.svg | `HS-Cares_Supply-Chain-Resilience` | name matches an existing pictograph |
| Marketing/Campaigns.svg | `Marketing_Campaign` | name matches an existing pictograph |
| Marketing/Digital Marketing.svg | `Marketing_Digital-Marketing` | name matches an existing pictograph |
| Marketing/Marketing.svg | `Marketing_Marketing` | name matches an existing pictograph |
| Marketing/Marketing Automation.svg | `Marketing_Marketing-Automation` | name matches an existing pictograph |
| Marketing/Omnichannel.svg | `Marketing_Omnichannel` | name matches an existing pictograph |
| Marketing/Print Marketing.svg | `Marketing_Print-Marketing` | name matches an existing pictograph |
| Marketing/Social Media Marketing.svg | `Marketing_Social-Media-Marketing` | name matches an existing pictograph |
| Marketing/Trade Shows.svg | `Marketing_Trade-Shows` | name matches an existing pictograph |
| Marketing/video.svg | `Business_Video` | name matches an existing pictograph |
| Medical/AED.svg | `Product-Categories_AED` | name matches an existing pictograph |
| Medical/Bandages & Tape.svg | `Medical_Bandage-Tape, Product-Categories_Bandage-Tape` | name matches an existing pictograph |
| Medical/Blood Collection.svg | `Product-Categories_Blood-Collection` | name matches an existing pictograph |
| Medical/Cardiology Equipment.svg | `Medical_Cardiology-Equipment` | name matches an existing pictograph |
| Medical/DME Mobility & Transfer.svg | `Product-Categories_DME-Mobility-Transfer` | name matches an existing pictograph |
| Medical/Dialysis.svg | `Product-Categories_Dialysis` | name matches an existing pictograph |
| Medical/Digital-Sensor.svg | `Product-Categories_Digital-Sensor` | name matches an existing pictograph |
| Medical/Disposable Exam Room Products.svg | `Product-Categories_Disposables-Exam-Room` | looks the same as Product-Categories_Disposables-Exam-Room (100%) |
| Medical/Exam Room.svg | `Product-Categories_Capital-Equipment` | decision: same artwork, reviewed by eye |
| Medical/Exam Room Equipment.svg | `Medical_Exam-Room-Equipment` | name matches an existing pictograph |
| Medical/Furniture.svg | `Product-Categories_Furniture` | name matches an existing pictograph |
| Medical/Gloves.svg | `Medical_Gloves` | name matches an existing pictograph |
| Medical/Health & Beauty Care.svg | `Product-Categories_Health-Beauty` | looks the same as Product-Categories_Health-Beauty (100%) |
| Medical/Imaging.svg | `Product-Categories_Imaging` | name matches an existing pictograph |
| Medical/Incontinence Product.svg | `Product-Categories_Incontinence-Products` | name matches an existing pictograph |
| Medical/Infection Control.svg | `Product-Categories_Infection-Control` | name matches an existing pictograph |
| Medical/Infectious Waste.svg | `Product-Categories_Infectious-Waste` | name matches an existing pictograph |
| Medical/Lab Equipment.svg | `Medical_Lab-Equipment` | name matches an existing pictograph |
| Medical/Mask.svg | `Product-Categories_Mask` | name matches an existing pictograph |
| Medical/Microbiology.svg | `Medical_Microbiology` | name matches an existing pictograph |
| Medical/Molecular Testing.svg | `Product-Categories_Molecular-Testing` | name matches an existing pictograph |
| Medical/Nutritional-Feeding.svg | `Product-Categories_Nutritional-Feeding` | name matches an existing pictograph |
| Medical/Orthopedics.svg | `Medical_Orthopedics` | name matches an existing pictograph |
| Medical/Pharma-OTC.svg | `Product-Categories_Pharma-OTC` | name matches an existing pictograph |
| Medical/Pharma-Rx.svg | `Product-Categories_Pharma-Rx` | name matches an existing pictograph |
| Medical/Pharma-Vaccines.svg | `Product-Categories_Pharma-Vaccines` | name matches an existing pictograph |
| Medical/Point of Care Reader.svg | `Product-Categories_Point-of-Care-Readers` | name matches an existing pictograph |
| Medical/Rapid Diagnostic Test Kits.svg | `Product-Categories_Centrifuges` | looks the same as Product-Categories_Centrifuges (100%) |
| Medical/Sport Medicine.svg | `Business_Sports-Medicine` | name matches an existing pictograph |
| Medical/Sports Medicine.svg | `Business_Sports-Medicine` | name matches an existing pictograph |
| Medical/Surface Disinfectants.svg | `Product-Categories_Surface-Disinfectants` | name matches an existing pictograph |
| Medical/Surgical Products.svg | `Product-Categories_Surgical-Products` | name matches an existing pictograph |
| Medical/Tables.svg | `Medical_Tables` | name matches an existing pictograph |
| Medical/Warranty.svg | `Business_Warranty` | name matches an existing pictograph |
| Medical/Waste Management.svg | `CSR_Waste-management` | name matches an existing pictograph |
| Medical/Wound Care Closure.svg | `Medical_Wound-Care-Closure` | name matches an existing pictograph |
| Product Categories/Absorbent Points.svg | `Product-Categories_Absorbent_Points` | name matches an existing pictograph |
| Product Categories/Alginate.svg | `Product-Categories_Alginate` | name matches an existing pictograph |
| Product Categories/Amalgamators.svg | `Product-Categories_Amalgamators` | name matches an existing pictograph |
| Product Categories/Autoclaves and Accessories.svg | `Product-Categories_Autoclaves-and-Accessories` | name matches an existing pictograph |
| Product Categories/Barrier.svg | `Product-Categories_Surface-Barriers` | decision: same artwork, reviewed by eye |
| Product Categories/Basic Printers.svg | `Product-Categories_Basic-Printers` | name matches an existing pictograph |
| Product Categories/Biohazard Specimen Bags.svg | `Product-Categories_Biohazard-Specimen-Bags` | name matches an existing pictograph |
| Product Categories/Blood Tubing Sets.svg | `Product-Categories_Blood-Tubing-Sets` | name matches an existing pictograph |
| Product Categories/CADCAM.svg | `Product-Categories_CADCAM` | name matches an existing pictograph |
| Product Categories/Canal Prep Solution.svg | `Product-Categories_Canal-Prep-Solution` | name matches an existing pictograph |
| Product Categories/Ceiling-Mounted Lighting.svg | `Product-Categories_Ceiling-Mounted-Lighting` | name matches an existing pictograph |
| Product Categories/Centrifuges.svg | `Product-Categories_Centrifuges` | name matches an existing pictograph |
| Product Categories/Chairs.svg | `Medical_Chairs` | name matches an existing pictograph |
| Product Categories/Characterization.svg | `Product-Categories_Characterization` | name matches an existing pictograph |
| Product Categories/Cleaners and Washers.svg | `Product-Categories_Cleaners-Washers` | looks the same as Product-Categories_Cleaners-Washers (100%) |
| Product Categories/Core Material.svg | `Product-Categories_Core-Material` | name matches an existing pictograph |
| Product Categories/Curing Lights.svg | `Product-Categories_Curing-Lights` | name matches an existing pictograph |
| Product Categories/Cytology Stains.svg | `Product-Categories_Cytology-Stains` | name matches an existing pictograph |
| Product Categories/Desensitizing.svg | `Product-Categories_Desensitizing` | name matches an existing pictograph |
| Product Categories/Diabetes.svg | `Product-Categories_Diabetes` | name matches an existing pictograph |
| Product Categories/Diabetes Care.svg | `Product-Categories_Diabetes-Care` | name matches an existing pictograph |
| Product Categories/Diagnostics.svg | `Product-Categories_Diagnostics` | name matches an existing pictograph |
| Product Categories/Dialyzers.svg | `Product-Categories_Dialyzers` | name matches an existing pictograph |
| Product Categories/Disposable Syringe Tips.svg | `Product-Categories_Disposable-Syringe-Tips` | name matches an existing pictograph |
| Product Categories/Dry Mouth.svg | `Product-Categories_Dry-Mouth` | name matches an existing pictograph |
| Product Categories/EdgeEndo.svg | `Product-Categories_Obturation` | decision: same artwork, reviewed by eye |
| Product Categories/Emergency Surgical.svg | `Product-Categories_AED` | looks the same as Product-Categories_AED (100%) |
| Product Categories/Endodontics.svg | `Product-Categories_Obturation` | decision: same artwork, reviewed by eye |
| Product Categories/Endodontics Accessories.svg | `Product-Categories_Endodontics-Accessories` | name matches an existing pictograph |
| Product Categories/Eyewear.svg | `Product-Categories_Eyewear` | name matches an existing pictograph |
| Product Categories/Fistula Needles.svg | `Product-Categories_Fistula-Needles` | name matches an existing pictograph |
| Product Categories/Fluoride.svg | `Product-Categories_Fluoride` | name matches an existing pictograph |
| Product Categories/Gingival Masking Material.svg | `Product-Categories_Gingival-Masking-Material` | name matches an existing pictograph |
| Product Categories/Gutta Percha.svg | `Product-Categories_Gutta_Percha` | name matches an existing pictograph |
| Product Categories/Gypsum.svg | `Product-Categories_Gypsum` | name matches an existing pictograph |
| Product Categories/Hand Hygiene.svg | `Product-Categories_Hand-Hygiene` | name matches an existing pictograph |
| Product Categories/Handpieces Burs.svg | `Product-Categories_Small-Equipment` | looks the same as Product-Categories_Small-Equipment (100%) |
| Product Categories/Impression Equipment.svg | `Product-Categories_Mixing-Units` | decision: same artwork, reviewed by eye |
| Product Categories/Impressions.svg | `Product-Categories_Impression-Tray` | decision: same artwork, reviewed by eye |
| Product Categories/Infection Control and PPE.svg | `Product-Categories_Infection-Control-and-PPE` | name matches an existing pictograph |
| Product Categories/Instruments.svg | `Product-Categories_Instruments` | name matches an existing pictograph |
| Product Categories/Irrigating Devices.svg | `Product-Categories_Irrigating` | looks the same as Product-Categories_Irrigating (100%) |
| Product Categories/Kulzer.svg | `Product-Categories_Composites-Restoratives` | looks the same as Product-Categories_Composites-Restoratives (100%) |
| HS_Global_EN_Pictograph-Product_Product-Categories_Lab-Coats-Grey.svg | `Product-Categories_Lab-Coats` | looks the same as Product-Categories_Lab-Coats (100%) |
| HS_Global_EN_Pictograph-Product_Product-Categories_Lab-Scales.svg | `Product-Categories_Lab-Scales` | name matches an existing pictograph |
| Product Categories/Lancets & Devices.svg | `Product-Categories_Lancets` | looks the same as Product-Categories_Lancets (100%) |
| Product Categories/Masks.svg | `Product-Categories_Mask` | name matches an existing pictograph |
| Product Categories/Medicaments.svg | `Product-Categories_Medicaments` | name matches an existing pictograph |
| Product Categories/Microbiology Instruments.svg | `Product-Categories_Microbiology-Instruments` | name matches an existing pictograph |
| Product Categories/Microscope Slides.svg | `Product-Categories_Microscope-Slides` | name matches an existing pictograph |
| Product Categories/Microscopes.svg | `Product-Categories_Microscopes` | name matches an existing pictograph |
| Product Categories/Milling Accessories.svg | `Product-Categories_Milling-Accessories` | name matches an existing pictograph |
| Product Categories/Milling Tools.svg | `Product-Categories_Milling-Tools` | name matches an existing pictograph |
| Product Categories/Mixing Units And Accessories.svg | `Product-Categories_Mixing-Units` | looks the same as Product-Categories_Mixing-Units (100%) |
| Product Categories/Mouth Wash.svg | `Product-Categories_Mouth-Wash` | name matches an existing pictograph |
| Product Categories/Nitrous Oxide Systems.svg | `Product-Categories_Nitrous-Oxide-Systems` | name matches an existing pictograph |
| Product Categories/Obturation Units And Systems.svg | `Product-Categories_Obturation` | looks the same as Product-Categories_Obturation (100%) |
| Product Categories/Operative Microscopes.svg | `Product-Categories_Operative-Microscopes` | name matches an existing pictograph |
| Product Categories/Oral Cleaning Aids.svg | `Product-Categories_Oral-Cleaning-Aids` | name matches an existing pictograph |
| Product Categories/Oral Rinses.svg | `Product-Categories_Oral-Rinses` | name matches an existing pictograph |
| Product Categories/Organizers, Measuring Devices And Stops.svg | `Product-Categories_Organizers` | looks the same as Product-Categories_Organizers (100%) |
| Product Categories/Pharmaceuticals.svg | `Product-Categories_Pharmaceuticals` | name matches an existing pictograph |
| Product Categories/Pharmaceuticals for Respiratory.svg | `Product-Categories_Pharmaceuticals-Respiratory` | looks the same as Product-Categories_Pharmaceuticals-Respiratory (100%) |
| Product Categories/Pipettes.svg | `Product-Categories_Pipettes` | name matches an existing pictograph |
| Product Categories/Pit And Fissure Sealants.svg | `Product-Categories_Pit-Fissure-Sealants` | decision: same artwork, reviewed by eye |
| Product Categories/Pit and Fissure Sealants.svg | `Product-Categories_Pit-Fissure-Sealants` | decision: same artwork, reviewed by eye |
| Product Categories/Point of Care Readers & Analyzers.svg | `Product-Categories_Point-of-Care-Readers` | looks the same as Product-Categories_Point-of-Care-Readers (100%) |
| Product Categories/Polyether.svg | `Product-Categories_Polyether` | name matches an existing pictograph |
| Product Categories/Preventive Other.svg | `Product-Categories_Dental-Misc` | looks the same as Product-Categories_Dental-Misc (100%) |
| Product Categories/Prophy Cups.svg | `Product-Categories_Prophy-Cups` | name matches an existing pictograph |
| Product Categories/Prophy Paste.svg | `Product-Categories_Prophy-Paste` | name matches an existing pictograph |
| Product Categories/Putty & Paste.svg | `Product-Categories_Putty-Paste` | name matches an existing pictograph |
| Product Categories/Rapid Diagnostic Test Kits.svg | `Product-Categories_Centrifuges` | looks the same as Product-Categories_Centrifuges (100%) |
| Product Categories/Respiratory Systems (Nebulizers).svg | `Product-Categories_Nebulizers` | looks the same as Product-Categories_Nebulizers (100%) |
| Product Categories/Respiratory Systems (Oxygen).svg | `Product-Categories_Oxygen` | looks the same as Product-Categories_Oxygen (99%) |
| Product Categories/Restraints.svg | `Product-Categories_Restraints` | name matches an existing pictograph |
| Product Categories/Rotary Insruments.svg | `Product-Categories_Sm-Equip-Handpieces` | looks the same as Product-Categories_Sm-Equip-Handpieces (99%) |
| Product Categories/Rubber Dam Materials.svg | `Product-Categories_Rubber-Dam` | looks the same as Product-Categories_Rubber-Dam (100%) |
| Product Categories/Scopes.svg | `Product-Categories_Scopes` | name matches an existing pictograph |
| Product Categories/Smart Devices.svg | `Product-Categories_Smart-Devices` | name matches an existing pictograph |
| Product Categories/Spirometers.svg | `Product-Categories_Spirometers` | name matches an existing pictograph |
| Product Categories/Suction Units.svg | `Product-Categories_Evacuation-Products` | looks the same as Product-Categories_Evacuation-Products (100%) |
| Product Categories/Temporary Filling Materials.svg | `Product-Categories_Temporary_Filling` | looks the same as Product-Categories_Temporary_Filling (100%) |
| Product Categories/Topical Anesthetic.svg | `Product-Categories_Topical-Anesthetic` | name matches an existing pictograph |
| Product Categories/Tourniquets.svg | `Product-Categories_Tourniquets` | name matches an existing pictograph |
| Product Categories/Ultrasonic Cleaners.svg | `Product-Categories_Ultrasonic-Cleaners` | name matches an existing pictograph |
| Product Categories/Ultrasonic Scalers and Polishers.svg | `Product-Categories_Ultrasonic-Scalers-and-Polishers` | name matches an existing pictograph |
| HS_Global_EN_Pictograph-Product_Product-Categories_Unisex-Pants-Grey.svg | `Product-Categories_Unisex-Pants` | looks the same as Product-Categories_Unisex-Pants (100%) |
| HS_Global_EN_Pictograph-Product_Product-Categories_Unisex-Top-Grey.svg | `Product-Categories_Unisex-Top` | looks the same as Product-Categories_Unisex-Top (100%) |
| Product Categories/Vinyl Polysiloxane.svg | `Product-Categories_Vinyl-Polysiloxane` | name matches an existing pictograph |
| Service First/Emergency.svg | `Service-First_Emergency` | name matches an existing pictograph |
| Service First/Installation.svg | `Service-First_Installation` | name matches an existing pictograph |
| Service First/Preventative-Maintenance.svg | `Service-First_Preventive-Maintenance` | decision: same artwork, reviewed by eye |
| Service First/Virtual-Service.svg | `Service-First_Virtual-Service` | name matches an existing pictograph |
| Solutions/Business Solutions.svg | `Solutions_Business-Solutions` | name matches an existing pictograph |
| Solutions/Clinical Solutions.svg | `Solutions_Clinical-Solutions` | name matches an existing pictograph |
| Solutions/Financial Solutions.svg | `Solutions_Financial-Solutions` | name matches an existing pictograph |
| Solutions/Supply Chain Solutions.svg | `Solutions_Supply-Chain-Solutions` | name matches an existing pictograph |
| Solutions/Technology Solutions.svg | `Solutions_Technology-Solutions` | name matches an existing pictograph |
| Team Schein Values/Corporate Citizenship.svg | `Team-Schein-Values_Corporate-Citizenship` | name matches an existing pictograph |
| Team Schein Values/Creative Encouragement.svg | `Team-Schein-Values_Creative-Encouragement` | name matches an existing pictograph |
| Team Schein Values/Diversity & Inclusion.svg | `Team-Schein-Values_Diversity-Inclusion` | name matches an existing pictograph |
| Team Schein Values/Ethics.svg | `Team-Schein-Values_Ethics` | name matches an existing pictograph |
| Team Schein Values/Greatest Asset.svg | `Team-Schein-Values_Greatest-Asset` | name matches an existing pictograph |
| Team Schein Values/Important Person.svg | `Team-Schein-Values_Important-Person` | name matches an existing pictograph |
| Team Schein Values/Shared Success.svg | `Team-Schein-Values_Shared-Success` | name matches an existing pictograph |

## Not added: duplicates inside the export

| Figma export | Same as |
|---|---|
| Product Categories/Culture Media.svg | `Medical_Cytology-History` |
| Product Categories/Reveal.svg | `Product-Categories_Preventive-Whitening` |
| Product Categories/Sealers And Cements.svg | `Product-Categories_Cements-and-Liners` |
| Business/Equipment Financing.svg | `Business_Equipment-Financing-EU` |
| Business/Practice Sales and Valuations.svg | `Business_Practice-Sales-and-Valuations-EU` |
| Dental/Air Abrasion Units.svg | `Product-Categories_Air-Abrasion-Units` |
| Dental/Cements & Liners.svg | `Product-Categories_Cements-and-Liners` |
| Dental/Compressors.svg | `Dental_Air-Abrasion-Units` |
| Dental/Cosmetic Dentistry.svg | `Product-Categories_Optident` |
| Dental/Equipment Parts.svg | `Dental_Bonding-Agents` |
| Dental/Implants.svg | `Product-Categories_Implants` |
| Dental/Injection.svg | `Product-Categories_Anaesthetics-and-Needles` |
| Dental/Orthodontics.svg | `Product-Categories_Orthodontics` |
| Dental/Surgical.svg | `Product-Categories_Surgical` |
| Dental/Tooth Brush.svg | `Product-Categories_Acclean` |
| Dental/Whitening.svg | `Product-Categories_Preventive-Whitening` |
| Dental/X-Ray.svg | `Product-Categories_X-Ray` |
