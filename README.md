# VesninMed Needs

Исследовательское программное обеспечение для оценки нутритивных потребностей.

Research software for nutritional requirements and reproducible calculation tests.

**Автор / Author:** Сергей Вячеславович Веснин (Sergey Vesnin).

## Назначение

- Личные потребности: здоровые взрослые 19–64 лет, поддерживающие текущую массу тела.
- Клинический пилот: синтетические профили взрослых с хронической болезнью почек, оценка нутритивного риска и условий применимости.
- Справочник физиологических норм, автономный HTML и Windows x64 на WebView2.

Не предназначено для назначения лечения; внешняя клиническая валидация не выполнена. Для испытаний используйте синтетические данные.

## Status and scope

This independent research repository contains the 0.8.7 source snapshot and its subsequent 0.8.8 joint-distribution candidate, historical clinical reference implementations, test fixtures and a Windows acceptance workflow. The 0.8.7 candidate passed the complete CI suite on 2026-12-07; see [acceptance record](docs/acceptance-2026-12-07.md). Version 0.8.8 is not an official release until separately accepted. Native acceptance and release publication are separate steps. No independent clinical validation has been completed. Do not use the software to prescribe treatment. Do not submit identifiable patient information in issues.

Public web demonstration: https://vesninmed.ru/tools/needs/runtime/0.8.7/

## Воспроизводимость / Reproducibility

Node.js 22; Playwright 1.58.2; .NET SDK 10.0.404 pinned in global.json for Windows. See PROVENANCE.json for the imported blob identifiers and reference commit. The CI checks the current implementation against a frozen reference in the same JavaScript runtime. A new repository commit changes BUILD.commit; its HTML must not replace the already published immutable 0.8.7 web file.

```sh
cd desktop/needs-research-windows
node build.mjs
node bundle-test.mjs
```

The generated HTML is in dist/. The Windows host needs WebView2 Runtime. GitHub Actions runs on changes to program sources and the workflow, or manually; it produces an acceptance candidate, not an official release. No website secrets or deployment permissions are used.

## Citation and rights

See CITATION.cff. A software license has not yet been granted. All rights in third-party source materials remain with their respective holders. Numerical reference values, source citations and original algorithm implementations are distinguished from reproduction of guideline documents. No guideline PDFs are included. See RIGHTS.md for limitations. Clinical thresholds require source-specific scientific review before changing them.
