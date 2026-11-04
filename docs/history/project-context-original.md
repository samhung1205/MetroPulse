# 早期專案背景原文

> 文件類型：歷史原文存檔。於 2026-10-13 文件整理時保留；原文中的「目前」、待辦、指令與資料範圍屬於當時脈絡。相對連結已調整到存檔位置。現在的操作請閱讀[使用說明書](../../README.md)與[文件總覽](../README.md)。

---

# PROJECT_CONTEXT.md

## Project Name
MetroPulse

## Project Identity
MetroPulse is a Taipei Metro recommendation system website derived from an academic project that applied Google PageRank concepts to Taipei Metro passenger-flow analysis.

This project is not just a generic travel website. Its distinctive value is that it preserves an academic modeling backbone while turning that logic into an interactive web product.

## Original Research Background
The original research modeled Taipei Metro station flows using PageRank-style transition analysis.

### Core Definitions
- `e_ij`: passenger flow from station `i` to station `j`
- `s_i`: total outbound passenger flow from station `i`
- `n`: total number of stations
- `gamma = 0.85`

### Transition Probability
`p_ij = gamma * (e_ij / s_i) + (1 - gamma) * (1 / n)`

### Ranking Logic
- construct a transition matrix from station-to-station flow
- use Power Method to compute the stationary distribution
- interpret `PR_j` as the popularity / importance of station `j` during a given time period

## Product Goal
Turn the research into a practical recommendation website.

### MVP Goal
Users can:
- select an origin station
- select a time period
- select a preference type
- receive Top 5 recommended stations
- see recommendation reasons and score breakdown

## What Makes This Project Different
The project should not behave like a random recommendation app.
Its differentiation comes from:
1. PageRank-based station importance
2. time-aware metro flow analysis
3. explainable recommendation scores
4. station preference / category matching
5. academic-to-product storytelling

## Recommendation System Direction
The MVP recommendation model should stay interpretable.

### Baseline Formula
`Score(j) = w1 * PR_j + w2 * p_ij + w3 * PreferenceMatch_j - w4 * TravelCost_ij`

### Interpretation
- `PR_j`: how important / popular station `j` is in the selected period
- `p_ij`: how strongly station `j` is connected from origin `i`
- `PreferenceMatch_j`: whether station `j` matches the chosen interest category
- `TravelCost_ij`: distance, station count, transfer burden, or similar penalty

### Important Rule
If the formula changes, the system should still be able to explain recommendations in plain language.

## Current Development Priorities
Based on the current stage of the repo, the main priorities are:
1. improve UI and homepage experience
2. fix bugs safely
3. refine recommendation logic
4. keep deployment stable
5. avoid unnecessary stack changes

## Current Tech Direction
The project currently follows this direction:
- Hono for server / routes
- TypeScript
- Vite build flow
- Cloudflare Pages deployment
- Cloudflare D1 database
- Wrangler for local/dev/deploy/db operations

This direction should be preserved unless the user explicitly asks for a migration plan.

## Development Principles
### 1. Preserve continuity
Prefer extending the current architecture over rewriting it.

### 2. Useful change
Default to minimal necessary changes that solves the task well.
If the issue is structural or repeatedly recurring, propose a refactor plan first
This reduces breakage and helps long-lived AI-assisted development.

### 3. Explain before changing
For non-trivial tasks, first explain:
- current behavior
- affected files
- short implementation plan

### 4. Demo first
Prioritize results that improve demo quality, stability, and clarity.

### 5. Avoid black-box complexity in MVP
Do not overcomplicate the recommendation system too early.
The academic logic and user-visible explanations matter more than model novelty in the current stage.

## Likely Future Extensions
These are valid later-phase directions, but not default MVP scope:
- multi-stop itinerary recommendation
- crowded vs less-crowded mode
- richer map-based visualization
- stronger station detail pages
- admin tools for data maintenance
- CI/CD automation
- staging / production environment separation

## Preferred AI Working Pattern
When helping on this project, AI agents should:
1. read repo context first
2. inspect relevant files
3. summarize current implementation
4. propose a short plan
5. make the smallest safe change
6. provide validation steps

## Anti-Patterns to Avoid
Avoid these unless explicitly requested:
- rewriting into React/Next.js just because it is popular
- large stylistic refactors with little product value
- mixing recommendation logic directly into page rendering without structure
- changing deploy flow unnecessarily
- adding heavy personalization systems too early
- hiding logic behind opaque scoring rules
