// Every photograph used on the site. All from Pexels (https://www.pexels.com/license/).
const photo = (id, slug, alt, art) => ({ id, page: `https://www.pexels.com/photo/${slug}-${id}/`, alt, art });

export const PHOTOS = {
  jollofPlate: photo(37538487, 'jollof-rice-and-chicken-meal-in-abuja-cafe-setting', 'A plate of jollof rice with chicken', 'bowl'),
  jollofPot: photo(36707708, 'traditional-jollof-rice-cooking-in-nigerian-setting', 'Jollof rice cooking in a large pot', 'bowl'),
  egusi: photo(35490114, 'spicy-nigerian-egusi-soup-in-red-bowl', 'A bowl of egusi soup', 'bowl'),
  plantain: photo(40108717, 'delicious-fried-plantains-on-a-white-plate', 'Fried plantain on a white plate', 'produce'),
  meatPie: photo(7368042, 'savory-meat-pie', 'A freshly baked meat pie', 'bread'),
  shawarma: photo(28897047, 'delicious-shawarma-wraps-with-fresh-ingredients', 'Shawarma wraps with fresh filling', 'wrap'),
  grill: photo(5779413, 'close-up-shot-of-a-person-holding-a-shawarma', 'A person holding a shawarma', 'wrap'),
  breadShelf: photo(35993723, 'rustic-bread-display-on-wooden-shelves', 'Loaves of bread on wooden shelves', 'bread'),
  bakeryShelves: photo(38304574, 'rustic-bakery-interior-with-fresh-bread', 'A bakery counter stacked with fresh bread', 'bread'),
  bakeryDisplay: photo(31688651, 'assortment-of-fresh-baked-goods-in-bakery-display', 'Baked goods in a bakery display', 'bread'),
  friedRice: photo(4940832, 'fried-rice-on-the-plate', 'A plate of fried rice', 'bowl'),
  riceBeans: photo(37121072, 'top-view-of-rice-dish-with-beans-on-black-plate', 'Rice and beans on a dark plate', 'bowl'),
  riceBowl: photo(19969203, 'rice-with-vegetables-on-a-plate', 'Rice with vegetables', 'bowl'),
  vegStall: photo(12252365, 'fresh-vegetables-on-a-stall', 'Fresh vegetables on a market stall', 'produce'),
  vegBaskets: photo(11925574, 'fresh-vegetables-in-baskets-at-market', 'Vegetables in market baskets', 'produce'),
  market: photo(33554298, 'vibrant-farmers-market-with-fresh-produce', 'A market table full of fresh produce', 'produce'),
  packing: photo(6995247, 'people-preparing-food-packs', 'People preparing food packs', 'people'),
  volunteers: photo(6591165, 'volunteers-boxing-foods-to-be-distributed', 'Volunteers boxing food for distribution', 'people'),
  familyMeal: photo(9706064, 'a-happy-family-eating-together', 'A family eating together', 'people'),
  friends: photo(6210506, 'group-of-friends-eating-lunch-together-while-having-a-conversation', 'Friends talking over lunch', 'people'),
  sharing: photo(6210437, 'a-woman-handing-the-glass-bowl-to-another-person', 'A woman passing a bowl of food to another person', 'people'),
  community: photo(40592791, 'community-meal-distribution-in-luanda-angola', 'A community meal being served', 'people'),
  kitchen: photo(32754757, 'busy-chef-cooking-in-a-professional-kitchen', 'A chef cooking in a restaurant kitchen', 'kitchen'),
  buffet: photo(28736727, 'chef-serving-delicious-nigerian-cuisine-at-event-buffet', 'A chef serving Nigerian dishes', 'kitchen')
};

export const remoteUrl = (key, width = 900) =>
  `https://images.pexels.com/photos/${PHOTOS[key].id}/pexels-photo-${PHOTOS[key].id}.jpeg?auto=compress&cs=tinysrgb&w=${width}`;
