# Parametrized Example Tasks

Three distinct, production-grade agent tasks designed for judge evaluation. Each task requires all three seller categories (**data** FX rate lookup, **scraping** catalogue extraction, and **inference** Hindi LLM synthesis) and is fully parametrized for live on-the-spot judge variable changes.

---

## Task 1: Indo-European Literary Import & Price Index
- **Domain Angle**: Global Cross-Border Publishing & Logistics
- **Description**: Evaluates overseas book releases, converts catalogue prices into Indian Rupees via ECB reference rates, and synthesizes an executive market intelligence briefing in Hindi for Indian distribution houses.

### Parameters
| Parameter | Default | Range / Judge Options | Purpose |
|---|---|---|---|
| `pages` | `2` | `1 .. 5` | Number of catalogue pages to scrape |
| `base_currency` | `EUR` | `EUR`, `USD`, `GBP` | Overseas publisher currency |
| `quote_currency` | `INR` | `INR`, `JPY`, `USD` | Target distribution currency |
| `budget` | `0.025 USDC` | `0.02 .. 0.05 USDC` | Max allowable expenditure |
| `max_concurrency` | `2` | `1 .. 4` | Parallel scraping concurrency |

### Execution Breakdown
1. **Data Seller** (`GET /rate?base=EUR&quote=INR`): 0.002 USDC
2. **Scraping Seller** (`GET /books?page=1`, `GET /books?page=2`): 2 x 0.005 = 0.010 USDC
3. **Inference Seller** (`POST /summarize`): Hindi synthesis of landed prices & top titles: 0.010 USDC
- **Total Expected Cost**: `0.022 USDC` (within 0.025 USDC budget cap).

---

## Task 2: Tokyo-Mumbai Tech Book Market Radar
- **Domain Angle**: Asian Academic Exchange & Higher Education Acquisition
- **Description**: Scrapes technical and academic catalogue pages, calculates Yen and Rupee purchasing parity, and generates a Hindi executive summary analyzing price disparities across Asian research hubs.

### Parameters
| Parameter | Default | Range / Judge Options | Purpose |
|---|---|---|---|
| `pages` | `3` | `1 .. 5` | Catalogue depth |
| `base_currency` | `USD` | `USD`, `EUR`, `GBP` | Base exchange benchmark |
| `quote_currency` | `JPY` | `JPY`, `INR`, `EUR` | Regional comparison currency |
| `budget` | `0.035 USDC` | `0.03 .. 0.06 USDC` | Spend ceiling |
| `max_concurrency` | `3` | `1 .. 5` | Multi-page scraping burst |

### Execution Breakdown
1. **Data Seller** (`GET /rate?base=USD&quote=JPY`): 0.002 USDC
2. **Scraping Seller** (`GET /books?page=3`, `page=4`, `page=5`): 3 x 0.005 = 0.015 USDC
3. **Inference Seller** (`POST /summarize`): Hindi comparative appraisal: 0.010 USDC
- **Total Expected Cost**: `0.027 USDC` (within 0.035 USDC budget cap).

---

## Task 3: Heritage Antiquarian & Cultural Archive Indexer
- **Domain Angle**: Rare Manuscripts & Archival Preservation
- **Description**: Performs a focused single-page catalogue scrape of heritage volumes, applies GBP to EUR reference exchange valuations, and produces a structured Hindi precis highlighting archival value.

### Parameters
| Parameter | Default | Range / Judge Options | Purpose |
|---|---|---|---|
| `pages` | `1` | `1 .. 2` | Catalogue page target |
| `base_currency` | `GBP` | `GBP`, `EUR`, `USD` | Source archival jurisdiction |
| `quote_currency` | `EUR` | `EUR`, `INR`, `USD` | Valuation currency |
| `budget` | `0.020 USDC` | `0.018 .. 0.03 USDC` | Lean transaction budget |
| `max_concurrency` | `1` | `1 .. 2` | Serial conservative execution |

### Execution Breakdown
1. **Data Seller** (`GET /rate?base=GBP&quote=EUR`): 0.002 USDC
2. **Scraping Seller** (`GET /books?page=1`): 0.005 USDC
3. **Inference Seller** (`POST /summarize`): Hindi cultural appraisal: 0.010 USDC
- **Total Expected Cost**: `0.017 USDC` (within 0.020 USDC budget cap).
