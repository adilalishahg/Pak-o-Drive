# Phase 05 — Premium Storefront & Conversion Optimization

## Status
**NOT STARTED**

## Objective
Upgrade Homepage, PLP (`/shop`, `/category/*`), PDP (`/product/*`), Cart, Guest Checkout, Order Tracking, and Policy/Info pages into a fast, honest, mobile-first automotive retail experience.

## Current Verified Problems
- Homepage fallback hero uses an Amazon Echo smart speaker (`photo-1543512214-318c7553f230`) and has a `visually-hidden` stuffed `<h1>`.
- Leftover non-automotive default categories (`Headphones`, `Chargers`, `Smartwatches`, `Mobile Accessories`).
- Mixed Bootstrap + Tailwind classes & inconsistent card heights.
- Shipping/return messaging varies across pages.

## Scope
- Homepage: clean announcement bar, header/search/nav, automotive hero with real visible `<h1>`, genuine delivery/COD benefits, Shop by Category, real best-sellers, featured collections, bundles, genuine reviews, automotive guides, footer.
- PLP: consistent card heights, filters (category, price, availability), sort, search, pagination, empty states.
- PDP: uncropped gallery + zoom, clear PKR price/discount, genuine stock state, variants, compatibility, specs, install guide, centralized delivery/return policy, genuine reviews, related items, Add to Cart + WhatsApp inquiry + mobile sticky bar.
- Cart & Checkout: server-reconciled totals, clear zone shipping estimate, guest 4-field COD checkout, duplicate-submit guard, crisp confirmation page.
- Info pages: About, Contact, FAQ, Shipping, Return, Privacy, Terms, Track Order, Blog, 404/Error.

## Out of Scope
- Forced customer account registration.
- Any fake urgency, fake viewers, or fake purchase popups.

## Dependencies
- Phases 1, 2, 4 complete.

## Implementation Tasks
- [ ] Replace Echo hero fallback & `visually-hidden` `<h1>` with genuine automotive hero.
- [ ] Migrate Header, Footer, Search, Category nav to design-system primitives.
- [ ] Refine Homepage sections using strictly verified data.
- [ ] Refine PLP cards, filters, sorting, pagination & empty states.
- [ ] Refine PDP gallery, specs, policy block, verified reviews, mobile bar.
- [ ] Streamline Cart & Guest Checkout with centralized shipping policy & idempotency key header.
- [ ] Align About, Contact, FAQ, Policies, Track Order, Blog, 404 pages.
- [ ] Verify across 7 viewports (`320`–`1920` px).

## Acceptance Criteria
- Real end-to-end guest checkout works cleanly on mobile (`360px` / `390px`) and desktop.
- Zero hydration warnings, zero horizontal overflow, zero fabricated data.
- `tsc`, `lint`, `build`, and responsive screenshots recorded.

## Rollback Strategy
Roll out page groups in separate commits so individual routes can revert cleanly.
