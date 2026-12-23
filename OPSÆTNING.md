# Opsætning og udgivelse

**Dette repo er offentligt.** Skriv aldrig sagsnavne, sagsnumre, adresser, kundenavne, tegninger, nøgler eller adgangskoder i kode, commits, pull requests eller issues. Det kan ikke trækkes tilbage. Brug `2600000 Eksempelvej 1 - Eksempelby` som eksempel. Udgivelsen stopper, hvis der står noget, der ligner et andet sagsnummer.

```
brandplan-releases (offentligt)
  main       kildekoden
  Releases   Mac-appen (DMG + opdateringsfil) - appen tjekker ved opstart og hver 6. time
  gh-pages   webudgaven til iPad og iPhone
```

## Udgiv en ny version

1. Lav ændringen på en gren, test, og flet den til `main` med en pull request.
2. **Actions → Udgiv ny version → Run workflow** med et højere nummer og en kort nyhedstekst (vises i appen).
3. Når den er grøn, kører **Opdatér webudgave** af sig selv.

Versionsnumre: sidste ciffer for rettelser, midterste for nye funktioner. Workflowet retter selv nummeret i filerne.

## Hemmeligheder (Settings → Secrets and variables → Actions)

| Navn | Indhold |
|---|---|
| `TAURI_SIGNING_PRIVATE_KEY` | Den private nøgle, der signerer opdateringer |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Adgangskoden til nøglen |

Nøglen skal også ligge i en password manager. Mistes den, kan installerede apps ikke længere opdatere sig selv og skal geninstalleres manuelt én gang.

## Installér på en Mac

1. Hent DMG-filen fra [seneste udgivelse](https://github.com/brandr-dk/brandplan-releases/releases/latest).
2. Åbn den, og træk **Brandr Brandplan** over i **Programmer**.
3. Første åbning: macOS siger, at udvikleren ikke kan bekræftes. Gå til **Systemindstillinger → Anonymitet og sikkerhed**, rul ned, og klik **Åbn alligevel**.
4. Højreklik på ikonet i Dock → **Valgmuligheder → Behold i Dock**.

Det skal kun gøres én gang. Opdateringer installeres derefter uden advarsler.
