# Developer handover: Shopping cart for guest shoppers

> **About this document.** A fictional developer handover written for this repository, paired with the practice PRD.
> It is practice material only and does **not** describe the real Toolshop implementation or its real behaviour.

| Field | Value |
|---|---|
| Feature | Shopping cart (guest, not logged in) |
| PRD version | 0.3 |
| Build | cart-0.3.1 (fictional) |
| Developer | Developer A (fictional) |

## Implemented behaviour
- **DH-1 Add to cart.** When a shopper selects a quantity on a product page and adds the item, a confirmation message appears. The navigation bar counter shows the number of different products in the cart; I designed it this way so shoppers can see how many distinct items they have at a glance.
- **DH-2 Cart contents.** The cart page lists each product with its unit price, quantity, and line total (unit price × quantity). The cart total is the sum of all line totals.
- **DH-3 Change quantity.** The quantity field in the cart accepts any whole number from 1 to 99. Changing the value updates the line total and the cart total.
- **DH-4 Quantity limit.** The 99-unit limit is checked when the shopper changes a quantity in the cart. Adding the same product again from the product page adds to the existing line without checking the 99-unit limit.
- **DH-5 Remove.** Removing a product makes its row disappear at once. The cart total is refreshed on the next page load.
- **DH-6 Out-of-range quantity.** Entering a value outside 1 to 99 in the cart replaces it with the last valid value without showing a message. I picked this behaviour since the open point was still undecided.
- **DH-7 Money format.** Prices and totals are shown in US dollars with two decimals.
- **DH-8 Cart storage.** The cart is kept in the browser for 7 days so guest shoppers keep their items if they return later.

## Known limitations
- Adding the same product repeatedly from the product page does not enforce the 99-unit cap.
- After removing a line, the cart total updates only on the next page load.

## How to verify
- Open <https://practicesoftwaretesting.com> in a browser as a guest without logging in.
- Test only through the public web pages: add products from product pages, open the cart, change quantities (including out-of-range values), and remove lines.
- Identify products by visible name and avoid the hourly demo reset window (hh:57 to hh:05 UTC).
- Reopen the browser to verify the guest cart stays saved.

## Not done
- Low-stock handling (owned by another team).
