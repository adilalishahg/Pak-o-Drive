# Pak-o-Drive Side-by-Side CPU Benchmark Report

## Methodology

- **Baseline**: `main` (`ab59b41`) in isolated temporary git worktree `C:\Users\Adil\AppData\Local\Temp\pd-bench-main`
- **Optimized**: `perf/cpu-optimization` (`a927f30`) in `C:\Users\Adil\Desktop\PakODrive-Optimized`
- **Builds**: Identical production builds (`next build` + `next start`), fetch cache cleared before each run; no production credentials loaded
- **Database**: Isolated local `MongoMemoryServer` (MongoDB `8.3.16`) seeded with identical synthetic dataset: **500 products, 20 categories, 50 blog posts**
- **Workload**: 10 warm-up requests + **3 rounds × 100 requests** per route per version at `CONCURRENCY = 5` (**3,600 measured requests** total)
- **Script**: `C:\Users\Adil\AppData\Local\Temp\pakodrive-qa-deps\bench-compare.mjs`
- **Raw data**: `C:\Users\Adil\AppData\Local\Temp\pakodrive-qa-deps\bench-results.json`

## Side-by-Side Comparison (`main` `ab59b41` → `perf/cpu-optimization` `a927f30`)

| Route | Metric | `main` (`ab59b41`) | Optimized (`a927f30`) | Change |
| --- | --- | ---: | ---: | ---: |
| `/` | CPU (s) | 25.719 | 0.906 | **-96.5%** |
| `/` | Peak Mem (MB) | 486.2 | 216.4 | -55.5% |
| `/` | Avg Latency (ms) | 499.96 | 39.96 | -92.0% |
| `/` | P95 Latency (ms) | 605.70 | 65.77 | -89.1% |
| `/` | Error Rate | 0.00% | 0.00% | 0.0% |
| `/` | Raw Bytes | 3,354,718 | 385,847 | -88.5% |
| `/` | Gzip Bytes | 347,339 | 29,679 | -91.5% |
| `/shop` | CPU (s) | 40.594 | 0.578 | **-98.6%** |
| `/shop` | Peak Mem (MB) | 493.3 | 289.9 | -41.2% |
| `/shop` | Avg Latency (ms) | 761.49 | 21.59 | -97.2% |
| `/shop` | P95 Latency (ms) | 891.88 | 33.07 | -96.3% |
| `/shop` | Error Rate | 0.00% | 0.00% | 0.0% |
| `/shop` | Raw Bytes | 5,036,115 | 233,619 | -95.4% |
| `/shop` | Gzip Bytes | 348,251 | 23,945 | -93.1% |
| `/product/qa-product-1` | CPU (s) | 10.125 | 2.906 | **-71.3%** |
| `/product/qa-product-1` | Peak Mem (MB) | 496.3 | 315.0 | -36.5% |
| `/product/qa-product-1` | Avg Latency (ms) | 189.21 | 59.59 | -68.5% |
| `/product/qa-product-1` | P95 Latency (ms) | 215.10 | 78.62 | -63.4% |
| `/product/qa-product-1` | Error Rate | 0.00% | 0.00% | 0.0% |
| `/product/qa-product-1` | Raw Bytes | 1,902,283 | 161,937 | -91.5% |
| `/product/qa-product-1` | Gzip Bytes | 313,382 | 26,685 | -91.5% |
| `/api/products?search=Turbo` | CPU (s) | 0.922 | 0.922 | 0.0% |
| `/api/products?search=Turbo` | Peak Mem (MB) | 496.3 | 323.2 | -34.9% |
| `/api/products?search=Turbo` | Avg Latency (ms) | 21.66 | 19.03 | -12.1% |
| `/api/products?search=Turbo` | P95 Latency (ms) | 30.05 | 24.02 | -20.1% |
| `/api/products?search=Turbo` | Error Rate | 0.00% | 0.00% | 0.0% |
| `/api/products?search=Turbo` | Raw Bytes | 843 | 843 | 0.0% |
| `/api/products?search=Turbo` | Gzip Bytes | 327 | 327 | 0.0% |
| `/cart` | CPU (s) | 9.234 | 0.500 | **-94.6%** |
| `/cart` | Peak Mem (MB) | 502.8 | 350.8 | -30.2% |
| `/cart` | Avg Latency (ms) | 168.94 | 10.85 | -93.6% |
| `/cart` | P95 Latency (ms) | 197.80 | 14.50 | -92.7% |
| `/cart` | Error Rate | 0.00% | 0.00% | 0.0% |
| `/cart` | Raw Bytes | 1,817,194 | 77,292 | -95.7% |
| `/cart` | Gzip Bytes | 302,907 | 16,237 | -94.6% |
| `/api/categories` | CPU (s) | 0.813 | 0.625 | **-23.1%** |
| `/api/categories` | Peak Mem (MB) | 502.8 | 354.6 | -29.5% |
| `/api/categories` | Avg Latency (ms) | 16.00 | 14.70 | -8.1% |
| `/api/categories` | P95 Latency (ms) | 19.69 | 21.52 | +9.3% (regression) |
| `/api/categories` | Error Rate | 0.00% | 0.00% | 0.0% |
| `/api/categories` | Raw Bytes | 11,787 | 11,787 | 0.0% |
| `/api/categories` | Gzip Bytes | 786 | 786 | 0.0% |
| **TOTAL / MAX** | **Total CPU (s)** | **87.407** | **6.437** | **-92.6%** |
| **TOTAL / MAX** | **Peak Mem (MB)** | **502.8** | **354.6** | **-29.5%** |

## Notes & Genuine Blockers

- **Error rate**: 0.00% across all 3,600 measured requests on both versions.
- **Minor regression observed**: `/api/categories` P95 latency rose from `19.69ms` to `21.52ms` (+9.3%), though its CPU fell -23.1% and average latency fell -8.1%.
- **No benchmark blockers**; both builds and all 3,600 requests ran cleanly against isolated `MongoMemoryServer`.
- **Docker daemon**: Not running locally (unrelated to this benchmark).
