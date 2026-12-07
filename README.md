# La Fresca – jídelní lístek IVECO

Týdenní jídelní lístek pro IVECO Vysoké Mýto. Web běží na Netlify jako statická stránka, bez administrace a bez přihlašování.

- Lístek ukáže uložené týdny ze souboru `public/data.json`.
- Kdokoli může načíst Excel, lístek upravit a stáhnout PDF (A4, A3, k tisku se spadávkou) nebo PNG (A4, A3, Full HD). Úpravy se nikam neukládají.

| Část | Soubor |
| --- | --- |
| Lístek a editor | `public/index.html` |
| Uložené týdny | `public/data.json` |
| Knihovny pro export a Excel | `public/vendor/` |
| Nastavení Netlify | `netlify.toml` |

Každá změna na GitHubu (větev `main`) se na Netlify nasadí sama.
