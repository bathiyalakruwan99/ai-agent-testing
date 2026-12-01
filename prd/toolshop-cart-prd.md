# PRD: Shopping cart for guest shoppers

> **About this document.** A practice product requirements document written for this repository so the agent
> workflow has a realistic input. It is fictional and is **not** the Toolshop project's own specification. Results
> describe deviations from this practice PRD, not from any official Toolshop requirement.

| Field | Value |
|---|---|
| Product | Toolshop practice web shop — <https://practicesoftwaretesting.com> |
| Feature | Shopping cart (guest, not logged in) |
| Version | 0.3 (draft for QA review) |
| Owner | Product team (fictional) |

## 1. Background
Guest shoppers abandon purchases when the cart shows unexpected quantities or totals. This release makes cart
behaviour predictable before checkout.

## 2. Goals
- G1. A shopper always knows how many units are in the cart and what they cost.
- G2. Quantities stay within limits the warehouse can ship.
- G3. The cart can be used with assistive technology.

## 3. Functional requirements
- **FR-1 Add to cart.** On a product page, the shopper selects a quantity and adds the product to the cart. A
  confirmation message appears, and the cart counter in the navigation bar shows the total number of units in the cart.
- **FR-2 Cart contents.** The cart page lists every product with its unit price, quantity and line total (unit price ×
  quantity). The cart total is the sum of the line totals.
- **FR-3 Change quantity.** In the cart, the shopper can change a product's quantity to any whole number from 1 to 99.
  The line total and cart total update.
- **FR-4 Quantity limit.** One product line can hold at most 99 units, however the units were added.
- **FR-5 Remove.** The shopper can remove a product from the cart. Its row disappears and the cart total updates.
- **FR-6 Accessibility.** Every interactive control in the cart has an accessible name (WCAG 2.2, 4.1.2 Name, Role,
  Value).

## 4. Non-functional notes
- **NFR-1** Totals are shown in US dollars with two decimals.
- **NFR-2** The cart is kept for the browser session.

## 5. Out of scope
Login, checkout, payment, discounts, search and filtering, product comparison.

## 6. Open points (product team)
- **OP-1** What the shopper sees when a quantity outside the allowed range is entered has not been decided yet.
- **OP-2** Stock limits for products with low stock are handled by another team.

## 7. Test environment notes
- Public demo; data is reset about every hour (around minute 00 UTC). Product ids change at each reset: identify
  products by visible name. Avoid running between hh:57 and hh:05 UTC.
- Test only through the public web pages, as a guest. No direct API calls, no account creation, no load.
