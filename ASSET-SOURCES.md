# Asset sources

## Photographs

All photographs are from Pexels and use the Pexels licence (https://www.pexels.com/license/), which allows free use without attribution. Photographers are credited on each source page.

KAPRIKA loads each photograph from the Pexels image address by default. If a photograph cannot load, the site shows a local illustration from `assets/images/art/` instead, so no image box is ever empty.

To store the photographs inside the project (recommended before launch), run `node tools/fetch-images.mjs` on a machine with internet access. It saves them to `assets/images/photos/` and the site then uses the local copies. This could not be done while building because the build environment blocked image hosts, so the photo choices were taken from Pexels search results and have not been visually checked.

| Key | Description | Source page |
|---|---|---|
| jollofPlate | A plate of jollof rice with chicken | https://www.pexels.com/photo/jollof-rice-and-chicken-meal-in-abuja-cafe-setting-37538487/ |
| jollofPot | Jollof rice cooking in a large pot | https://www.pexels.com/photo/traditional-jollof-rice-cooking-in-nigerian-setting-36707708/ |
| egusi | A bowl of egusi soup | https://www.pexels.com/photo/spicy-nigerian-egusi-soup-in-red-bowl-35490114/ |
| plantain | Fried plantain on a white plate | https://www.pexels.com/photo/delicious-fried-plantains-on-a-white-plate-40108717/ |
| meatPie | A freshly baked meat pie | https://www.pexels.com/photo/savory-meat-pie-7368042/ |
| shawarma | Shawarma wraps with fresh filling | https://www.pexels.com/photo/delicious-shawarma-wraps-with-fresh-ingredients-28897047/ |
| grill | A person holding a shawarma | https://www.pexels.com/photo/close-up-shot-of-a-person-holding-a-shawarma-5779413/ |
| breadShelf | Loaves of bread on wooden shelves | https://www.pexels.com/photo/rustic-bread-display-on-wooden-shelves-35993723/ |
| bakeryShelves | A bakery counter stacked with fresh bread | https://www.pexels.com/photo/rustic-bakery-interior-with-fresh-bread-38304574/ |
| bakeryDisplay | Baked goods in a bakery display | https://www.pexels.com/photo/assortment-of-fresh-baked-goods-in-bakery-display-31688651/ |
| friedRice | A plate of fried rice | https://www.pexels.com/photo/fried-rice-on-the-plate-4940832/ |
| riceBeans | Rice and beans on a dark plate | https://www.pexels.com/photo/top-view-of-rice-dish-with-beans-on-black-plate-37121072/ |
| riceBowl | Rice with vegetables | https://www.pexels.com/photo/rice-with-vegetables-on-a-plate-19969203/ |
| vegStall | Fresh vegetables on a market stall | https://www.pexels.com/photo/fresh-vegetables-on-a-stall-12252365/ |
| vegBaskets | Vegetables in market baskets | https://www.pexels.com/photo/fresh-vegetables-in-baskets-at-market-11925574/ |
| market | A market table full of fresh produce | https://www.pexels.com/photo/vibrant-farmers-market-with-fresh-produce-33554298/ |
| packing | People preparing food packs | https://www.pexels.com/photo/people-preparing-food-packs-6995247/ |
| volunteers | Volunteers boxing food for distribution | https://www.pexels.com/photo/volunteers-boxing-foods-to-be-distributed-6591165/ |
| familyMeal | A family eating together | https://www.pexels.com/photo/a-happy-family-eating-together-9706064/ |
| friends | Friends talking over lunch | https://www.pexels.com/photo/group-of-friends-eating-lunch-together-while-having-a-conversation-6210506/ |
| sharing | A woman passing a bowl of food to another person | https://www.pexels.com/photo/a-woman-handing-the-glass-bowl-to-another-person-6210437/ |
| community | A community meal being served | https://www.pexels.com/photo/community-meal-distribution-in-luanda-angola-40592791/ |
| kitchen | A chef cooking in a restaurant kitchen | https://www.pexels.com/photo/busy-chef-cooking-in-a-professional-kitchen-32754757/ |
| buffet | A chef serving Nigerian dishes | https://www.pexels.com/photo/chef-serving-delicious-nigerian-cuisine-at-event-buffet-28736727/ |

## Other assets

- Illustrations in `assets/images/art/` and `assets/icons/favicon.svg`: drawn for this project.
- Interface icons: inline SVG drawn for this project.
- Font: DM Sans, SIL Open Font Licence 1.1 (`assets/fonts/OFL.txt`).

## Social logos and demo video

- Social logos (Instagram, X, Facebook, TikTok, YouTube) are the single colour paths from Simple Icons (https://simpleicons.org, CC0 1.0). They remain trademarks of their owners and are used only to link to KAPRIKA's own profiles.
- `assets/media/kaprika-demo.*` is a screen recording of this website made with `tools/record-demo.mjs`. It contains no third party footage. The photos inside it come from the sources listed above (or the built in illustrations when the photo host was not reachable).
