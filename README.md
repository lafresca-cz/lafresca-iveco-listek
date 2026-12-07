# La Fresca – jídelní lístek IVECO

Týdenní jídelní lístek pro IVECO Vysoké Mýto: načtení z Excelu, úpravy, alergeny a export do PDF (A4, A3, k tisku se spadávkou) a PNG (A4, A3, Full HD). Web běží na Netlify, uložené týdny jsou v Netlify Blobs.

- **Lístek:** `https://<adresa-webu>/`. Každý vidí uložené týdny a stáhne si PDF i PNG. Bez přihlášení může lístek upravit a stáhnout, ale neuloží ho.
- **Úpravy (administrace):** `https://<adresa-webu>/admin/` nebo tlačítko „Přihlásit pro úpravy“, přihlášení heslem. GitHub ani účet na Netlify nepotřebuješ. Po přihlášení jde ukládat týdny, mazat je a měnit linie, ceny a texty.

| Část | Soubor |
| --- | --- |
| Lístek a editor | `public/index.html` |
| Knihovny pro export a Excel | `public/vendor/` |
| Serverová část (čtení, ukládání, přihlášení) | `netlify/functions/api.mjs` |
| Týdny převzaté z verze v Claude (nahrají se jednou, při prvním spuštění) | `netlify/functions/seed.json` |

## Nasazení (jednorázově)

1. Na [app.netlify.com](https://app.netlify.com) zvol **Add new project → Import an existing project → GitHub** a vyber tenhle repozitář. Nastavení se načte z `netlify.toml`.
2. V **Project configuration → Environment variables** přidej `ADMIN_PASSWORD` (heslo pro úpravy, aspoň 12 znaků).
3. Spusť **Deploy**. Každá změna na GitHubu (větev `main`) se nasadí sama.

Heslo změníš v `ADMIN_PASSWORD` a novým nasazením. Přihlášení platí 12 hodin, po 8 špatných pokusech se přihlašování na 15 minut zablokuje.
