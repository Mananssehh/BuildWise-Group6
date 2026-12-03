# Automatic retailer price search

Shoppers can select Find cheaper on catalog cards or AI recommendation lines.
BuildWise sends the part name to Brave Web Search, limits discovered URLs to
Newegg, Best Buy, Micro Center and B&H, and checks up to six product pages.
Each retailer is limited to two candidate listings. The public search route
has a per-IP rate limit and caches successful checks for 20 minutes.

## Host setup

Create a Brave Search API key at https://api-dashboard.search.brave.com/
and add it to the BuildWise Worker's Cloudflare secrets as
BRAVE_SEARCH_API_KEY. Save and deploy the secret in Cloudflare.

The key stays on the server. Search-provider fees and allowances follow the
selected provider account plan. This update does not subscribe to a plan.

## Matching and prices

Matching requires the product name's model terms. Distinct suffixes, used or
refurbished product titles, and explicitly unavailable offers are rejected.
Products in the sample catalog do not include full manufacturer SKU numbers,
so shoppers must still compare detailed listing specifications and condition.
Retailer data is extracted from public Product JSON-LD and must have a positive
USD price. Aggregate price ranges are rejected. Site restrictions, timeouts,
missing structured offers, and model mismatches are reported without bypasses.

Results show advertised item price, savings against the sample catalog price,
retailer links, and search time. Shipping, tax, coupons, condition and final
availability must be checked on the retailer's checkout page. No result is a
claim to have checked every store on the internet.

Manual retailer URL checks and retailer search links remain available.

Documentation:
https://api-dashboard.search.brave.com/documentation/services/web-search
