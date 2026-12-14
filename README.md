# County assisted living

How much licensed assisted living does each Nebraska county have? A single-page app for local newsrooms, built on the monthly Nebraska DHHS assisted living facility roster.

**Use it:** https://nebraska-journalism-ai.github.io/county-assisted-living/

## What it shows

- Facilities, licensed beds and the change since last month for every county, including the counties with none
- How many facilities in each county have memory care, and the share certified for the Aged and Disabled Medicaid waiver
- Each county's facilities with their towns, beds, services and licensees
- Facilities that opened or left the roster since last month
- The largest licensees statewide

Everything you see can be downloaded as a CSV.

## How it works

Plain HTML, CSS and JavaScript with no build step. The app reads two files:

- `data/latest.csv`: the newest monthly roster
- `data/previous.csv`: the roster before it

A workflow (`.github/workflows/refresh-data.yml`) runs on the 17th of each month, a day after [dhhs-assisted-living-facilities](https://github.com/nebraska-journalism-ai/dhhs-assisted-living-facilities) collects the new roster. It copies the two newest snapshots here, checks that they look right, and commits them. You can also run it by hand from the Actions tab.

## Caveats

Licensed beds are license capacity, not residents or open beds. Memory care and Medicaid waiver flags come from the services listed on the roster, which the parser sometimes runs together with other text. Nursing homes are licensed separately and are not included. Check surprising numbers against the [state's roster](https://dhhs.ne.gov/licensure/Documents/ALF%20Roster.pdf).

Part of the [Nebraska Journalism AI Workshop](https://nebraska-journalism-ai.github.io/).
