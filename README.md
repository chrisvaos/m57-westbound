# M57 Westbound

A browser driving simulator about one engine: BMW's M57 straight-six diesel. Ten cars that came with it, real tunes and parts, and real roads.

**Play it: https://chrisvaos.github.io/m57-westbound/**

![Title screen: a silver E90 at sunset with a black diesel plume](preview.jpg)

## What is in it

- **I-70 westbound** from Golden, Colorado to Green River, Utah, in sections, on surveyed alignment and elevation.
- **Bonus roads:** McClure Pass, Pikes Peak, Independence Pass, Loveland Pass, Berthoud Pass, and Kebler Pass as a dirt rally course.
- **Further afield:** US 6 across northern Pennsylvania (Wellsboro to Coudersport), the Overseas Highway in Florida (Key Largo to Key West), and the A-397 in Spain (San Pedro de Alcántara to Ronda), with local signs, plants, speed units and sea-level air.
- **Four tyre models** you can switch between: Pacejka Magic Formula, brush, TMeasy and LuGre.
- **An engine model** that computes torque from trapped air, fuel and friction, so altitude, turbo lag, smoke limits and heat all show up while you drive.
- **Tunes and parts** set to the figures their makers publish, with a link to each source in the garage.
- Free drive, commuter, quick and flat-out races, traffic, keyboard, touch, gamepad or wheel.
- **Phones:** touch controls that fit any screen. On Android the drive fills the screen sideways, Back pauses, and the phone buzzes on rumble strips and contact.

## Run it yourself

It is plain JavaScript modules with no build step. Serve the folder and open it:

```
python3 -m http.server 8000
```

After changing a car you can drive, run `node tools/slim.mjs <name>` to remake its lighter close-up model for phones.

Checks run with Node, for example `node test/validate.mjs` (acceleration, grip and braking against road tests) or `node test/route.mjs`.

## What is measured and what is estimated

The in-game **About** tab lists where the numbers come from and which ones are estimates. Many warning signs, some weights and centre-of-gravity heights, and some tune figures are estimates and are labelled that way.

## Credits

**Roads, buildings, barriers and signs:** © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL](https://opendatacommons.org/licenses/odbl/). The road files in `data/` are derived from OpenStreetMap and are available under the same licence.

**Terrain:** USGS 3DEP and other sources through [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/). **Imagery:** USGS. **Land cover:** [NLCD 2021](https://www.mrlc.gov/).

**Spain:** heights (MDT05, MDT25) and aerial photos (PNOA) [CC BY 4.0 scne.es](https://www.scne.es/), Instituto Geográfico Nacional. Land cover: [ESA WorldCover 2021](https://esa-worldcover.org/), CC BY 4.0, © ESA WorldCover project, contains modified Copernicus Sentinel data (2021) processed by the ESA WorldCover consortium.

**3D rendering:** [three.js](https://threejs.org/), MIT.

**Car models**, all [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), cleaned up, reshaped, rescaled and repainted for this game:

| Model | Author |
|---|---|
| BMW 320i E90 Low Polly | rifdanzz |
| 4Runner from Photogrammetry | bobxor |
| Toyota Pickup truck | alban |
| [2014 Subaru Outback](https://sketchfab.com/3d-models/5997e878518a41a785d0ad461c0e6b81), [Legacy Outback](https://sketchfab.com/3d-models/37eddc596fa14edd8569962468f21dac), [2000 Forester](https://sketchfab.com/3d-models/23b1cd2b29634cc1b6694a18e18b7c78), [Highlander](https://sketchfab.com/3d-models/746d55cffe2b49d0b130700d6878db91) | Spiicy (spiiiiicy) |
| [2004 4Runner](https://sketchfab.com/3d-models/5db24ffa1a8a4107bc47c54e8ca28182), [2009 Camry](https://sketchfab.com/3d-models/41d65f0211964891bdaff90103dd5ae5), [2005 Explorer](https://sketchfab.com/3d-models/0c8110129d1a4e049ec6d18a814f26ed) | Giz (Gizmitt) |
| [2024 Forester](https://sketchfab.com/3d-models/06b5afc7402e40b2b32203d053c32cb3) | agent (agentmooshroom5) |
| [Dodge Aries K](https://sketchfab.com/3d-models/ee0ab8ca2221493b991d0ad3be176524) | costoWRLD |
| [Mini Cooper S R53](https://sketchfab.com/3d-models/dKJcgDbpBR2zkCa5ZyH2RSpRRuq) | owystyle |
| [Ford Econoline](https://sketchfab.com/3d-models/e6b8f9da1c984b0592befe8c9011e2d9) | Ilya (delovoy_ilyxa) |
| [Mitsubishi Galant](https://sketchfab.com/3d-models/eb59fdf7593f42d99c7c96bc85381657) | IQTO |

The original model files are not in this repository. The other bodies were made for this game.

## Not affiliated

BMW is a trademark of BMW AG. BMW, the other car makers, and the tuners named in the garage have no part in this project and do not endorse it. Tune figures are advertised numbers, not independent tests. Emissions deletes are modelled for closed-course use only and are illegal on public roads.

## Driving with friends

The Friends tab opens a room for up to eight drivers and gives you a link to share. Browsers connect to each other directly through [PeerJS](https://peerjs.com/) 1.5.5 (MIT licence), so people in a room could see each other's IP address. Nothing is contacted until someone opens or joins a room.

**On a phone** the wheel is a wide pad: zero is wherever the thumb lands, the middle is fine and the ends are quick, and a short lag takes out its shake (`THUMB` in `src/physics/steer.js`, checked by `node test/thumb.mjs`). `src/tips.js` advises once on leaving an app's built-in browser, using Chrome and turning the phone sideways, with a link to copy.

**Map downloads** are made from the full files: `node tools/squeeze.mjs` turns each `route.json` and `world/far.json` into `road.json`, `world/hills.json` and one hill file per 32 km square, losslessly. Run it after rebuilding a route; `node test/squeeze.mjs` compares every number.

**Campaign** starts with $6,000 and no car. Sixteen events, one for each section of I-70, run west from Golden to Green River; a top-three finish opens the next one. Prize money buys cars and parts at the garage's prices, each car keeps the parts bought for it, and selling a car pays half. The save lives in the browser (`localStorage`) with a backup file to download and load, and nothing in a loaded file is trusted. Free play and rooms stay fully unlocked and never earn money. The rules are in `src/career.js`, the screens in `src/campaign.js`; `node test/career.mjs` checks the rules, and `node test/purse.mjs 0/6` to `5/6` print how each event's rivals compare with typical player cars.

**Drive with anyone** puts up to eight strangers on I-70 in one free drive, with no code. There is no list and no server for it: the rooms are numbered places with fixed codes on the PeerJS server. The first person to take a place hosts it, later ones join, a full room sends people to the next place, and when a host leaves the others pick a new one and carry on from where they were. Typed names are not sent, everyone is a number, cars pass through each other, and the game warns about IP addresses before the first drive. Adding `#open` to the address opens that screen directly.
