// Default list content, keyed by list key. Parsed by src/catalog/parse.ts.
// Syntax: "## Section" starts a section ("## Section | note=..." adds a section size/qty note).
// Other non-blank lines are items: "Name | q=2 | note=... | per=day | when=rain | att=Scope; Sling | ammo=..."
export const LIST_CONTENT: Record<string, string> = {
  always: `
## Under-seat duffle | note=60L duffle
First-aid kit
Trauma kit with tourniquet
Headlamp | q=2
Spare AA and AAA batteries
Rain jacket
Beanie and work gloves
Wool socks, spare pair
Emergency blanket | q=2
Water bottles, 1L | q=2
MREs or freeze-dried meals | q=2
Fire starter and lighter
Toilet paper and wet wipes
Paper maps for the region

## Recovery gear
Kinetic recovery rope, 7/8"
Tree saver strap
Soft shackles | q=4
Bow shackles, 3/4" | q=2
Receiver shackle mount
Traction boards | q=2
Shovel, long handle
Snatch block
Recovery gloves
Winch controller and remote
Hi-lift jack with base plate | note=check pins and lube before season

## Tools
Socket set, 1/4" and 3/8" drive
Combination wrenches, SAE and metric
Screwdriver multi-bit
Pliers, locking and needle-nose
Adjustable wrench, 12"
Cordless impact with lug socket
Tire iron and wheel lock key
Zip ties, assorted
Duct tape
Electrical tape and wire connectors
Hose clamps, assorted
Mechanic's wire

## Fluids & spares
Motor oil | q=2 | note=1 qt each
Coolant, 50/50 premix
Brake fluid
Power steering fluid
Spare serpentine belt
Spare fuses and relays
Jumper pack, lithium
Diesel or gas can, 5 gal | note=fill before leaving pavement
Funnel
Shop towels

## Air & tire
Portable air compressor
Tire deflators | q=4
Tire pressure gauge
Tire plug kit
Valve cores and cap tool
Full-size spare, checked
Bottle jack, 6 ton
Wheel chocks | q=2

## Comms & nav
GMRS radio, handheld | q=2
Satellite messenger
Phone mount and charging cable
Offline maps downloaded
Power inverter
USB power bank
`,

  rzr: `
## On-board kit
First-aid kit, compact
Fire extinguisher, 2.5 lb
Tow strap, 20 ft
Soft shackles | q=2
Tire plug kit
Mini 12V compressor
Tire pressure gauge
Headlamp
Paper map of trail system

## Tools & spares
Spare drive belt | note=pre-broken-in, with belt tool
Belt removal tool
Spare CV boot kit
Spare fuses
Metric socket set
Torx and Allen bits
Zip ties and duct tape
Tow hitch pin and clip
Spare lug nuts | q=4

## Rider gear
Helmets | q=2
Goggles | q=2
Youth helmet | when=kids
Riding gloves | q=2
Buffs or dust masks | q=4
Rain gear | when=rain
Heated gloves | when=sxsIce
Hand warmers | when=sxsIce

## Fuel & fluids
Fuel can, 5 gal
Engine oil, 1 qt
Coolant, 1 qt
Grease gun and zerk fittings

## Hauling & storage
Cargo box
Bungee net
Gun scabbards | q=2
Rear rack cooler
Ratchet straps, 1" | q=4
Ice shanty and auger mount | when=sxsIce

## Trailering
Trailer tie-down straps | q=4 | when=towSxs
Axle straps | q=4 | when=towSxs
Wheel chocks | q=2 | when=towSxs
Trailer lock | when=towSxs
Safety chains check | when=towSxs
Trailer lights check | when=towSxs
`,

  duckboat: `
## USCG safety
Life jackets, Type III | q=4
Throwable cushion, Type IV
Fire extinguisher, B-1
Sound signal, whistle or horn
Visual distress signals, day and night
Navigation lights, working
Registration and boat card
Kill switch lanyard | q=2

## Motor
Spare shear pins | q=3
Spare spark plugs | q=2
Plug wrench
Fuel tank, full | note=fresh fuel with stabilizer
Fuel line and primer bulb
Two-stroke or gear oil
Prop wrench and spare prop nut
Push pole or paddle

## Boat & trailer
Bow line and stern line
Anchor with 50 ft rope | q=2
Bilge pump, manual
Drain plug, spare
Transom straps | q=2
Trailer winch strap check
Spotlight, rechargeable
Dry bag
Mud motor grease | note=grease every trip

## Blind & decoys
Boat blind frame and grass
Fresh brush and zip ties
Decoy bags | q=3
Weighted decoy lines
Motion decoy and batteries
Decoy anchors, spare | q=6
Jerk cord rig
Blind bag

## Launch & cold weather
Waders, breathable or neoprene
Wader belt
Headlamps | q=2
Thermos of coffee
Extra warm layer in dry bag
Tow straps | when=towHauler
`,

  toyhauler: `
## Hookups
Fresh water hose, drinking-safe, 25 ft | q=2
Water pressure regulator
Inline water filter
Sewer hose, 20 ft
Sewer hose support
Clear elbow and bayonet fitting
Disposable gloves
30A power cord
30A to 15A adapter
Surge protector
Extension cord, heavy duty

## Leveling & setup
Leveling blocks | q=10
Wheel chocks | q=4
Stabilizer jack pads | q=4
Drill with stabilizer socket
Bubble level
Tongue jack pad
Hitch lock

## Towing
Weight distribution bars | when=towHauler
Sway control | when=towHauler
Brake controller check | when=towHauler
Breakaway cable | when=towHauler
Safety chains and hooks | when=towHauler
Lights and signal check | when=towHauler
Tire pressure check, all axles | when=towHauler
Lug nut torque check | when=towHauler

## Garage tie-downs
Ratchet straps, 1-3/4" | q=4
Axle straps | q=4
D-ring floor anchors check
Wheel chock for garage
Ramp door latch pins
Fuel station nozzle check

## Interior
Bedding and pillows
Towels | q=4
Kitchen kit: pots, pan, utensils
Paper towels and trash bags
RV toilet paper
Holding tank treatment
Propane tanks, full | q=2
Smoke and CO detector batteries
Broom and dustpan
Door mat
Games bin | when=kids
`,

  trip: `
## Tent
Rooftop tent cover and straps
Ladder and ladder pins
Annex room | when=rain
Rain fly | when=rain
Condensation mat
Tent brush and dustpan
Tent light strip
Awning and awning poles
Guy lines and stakes | q=6

## Sleep
Mattress topper
Sleeping bags | q=2
Kids' sleeping bags | when=kids
Pillows | q=2
Fitted sheet
Wool blanket
Tent heater, battery or diesel | when=snow
Earplugs

## Power & light
Portable power station
Solar panel, folding
Lantern
Camp string lights
USB fan | when=sun

## Tools & upkeep
Tent zipper lube
Seam sealer
Spare mounting bolts | q=4
Torque wrench check on mounts
Step stool

## Comfort
Camp chairs | q=2
Kids' camp chairs | when=kids
Folding table
Bug screen and repellent | when=bugs
Shoe organizer for ladder
`,

  edc: `
## Pocket
Folding knife
Multi-tool
Flashlight, 1000 lm
Lighter
Wallet
Keys and truck fob
Phone
Pen

## Carry
Handgun and holster
Spare magazine
Tourniquet, belt or ankle
Compact first-aid pouch

## Bag
Charging cable and brick
Power bank
Sunglasses | when=sun
Lip balm
Hand sanitizer
Painkillers and antacids
Notebook
Paracord, 20 ft
Snacks
`,

  camera: `
## Cameras
Mirrorless body
Backup body
Action cameras | q=2
Phone gimbal
Drone | note=check local and hunting-season drone rules

## Lenses & mounts
Telephoto zoom
Wide-angle zoom
Lens cloths | q=3
Tripod
Clamp and arm mount
Suction cup mount for truck
Head and chest mounts

## Power & storage
Camera batteries | q=4
Drone batteries | q=3
Battery charger, dual
SD cards | q=6
SSD for backups
Laptop and charger
USB-C hub

## Audio
Wireless lav mics | q=2
Shotgun mic
Dead cat windscreens | q=2
Headphones

## Weather
Rain covers | when=rain
Dry bag for gear | when=rain
Lens pen and rocket blower
Silica packs
`,

  trailcam: `
## Cameras
Cellular trail cameras | q=4
Standard trail cameras | q=4
Security boxes | q=4
Cable locks | q=4
Mounting straps | q=8
Tree mounts, screw-in | q=4

## Power & storage
Lithium AA batteries | q=48
Solar panels | q=2
SD cards, 32GB | q=10
SD card reader for phone
Spare card case

## Placement
Hand saw
Pruners
Mineral and attractant
Scent-free spray
Gloves, rubber
GPS or mapping app with pins
Flagging tape

## Records
Camera log sheet | note=location, date set, card and battery swaps
Cellular plan check
Firmware updates
`,

  rangebag: `
## Safety
Ear protection, electronic
Foam earplugs | q=10
Shooting glasses
Range first-aid kit
Tourniquet

## Targets
Paper targets | q=20
Target stapler and staples
Target pasters
Steel target and stand
Spray adhesive

## Shooting aids
Bipod
Rear bag
Shooting mat
Spotting scope or binos
Chronograph
Data book and pencil

## Tools
Multi-tool
Scope turret tool
Torque driver with bits
Bore snake
Cleaning rod and patches
Gun oil
Lens cleaning kit
Chamber flags | q=4

## Ammo
Rifle ammo for session
Handgun ammo for session
Rimfire ammo
Magazines, loaded check
Brass bag
`,

  bowcase: `
## Bow
Compound bow
Release aid
Spare release
Arm guard
Bow sling

## Arrows
Field point arrows | q=6
Broadhead arrows | q=6
Practice broadheads
Arrow puller

## Tools & spares
Bow tool multi-tool
Allen wrench set
Spare peep sight
Spare D-loop material
String wax
Serving thread
Spare nock set
Lighted nocks, spare | q=3
Rangefinder
Bow press card or shop contact

## Target
Bag target
Foam 3D target
Block target for broadheads
`,

  travelkit: `
## Dopp kit
Toothbrush and toothpaste
Floss
Deodorant
Razor and shaving cream
Shampoo and body wash
Comb or brush
Nail clippers
Tweezers
Lip balm
Sunscreen | when=sun
Bug spray | when=bugs

## Meds
Prescription meds
Ibuprofen and acetaminophen
Antihistamine
Anti-diarrhea
Antacids
Band-aids and moleskin
Contact lenses and solution

## Chargers
Phone charger and cable
Wall brick, multi-port
Watch charger
Power bank
Earbuds and case
Car charger

## Documents
ID and hunting license
Insurance cards
Credit card and cash
Printed reservations
`,

  huntarchery: `
## Bow & arrows
Compound bow, tuned
Arrows with broadheads | q=6
Practice arrows | q=3
Release aid
Spare release
Quiver

## Tools
Allen wrench set
Bow multi-tool
Broadhead wrench
String wax
Spare nocks
Spare lighted nocks | q=2
Arrow puller

## Stand & sit
Saddle or treestand
Climbing sticks
Safety harness and lineman's rope
Bow hanger
Pull-up rope
Seat cushion

## Scent & concealment
Scent-free soap and spray
Face paint or mask
Gloves, thin camo
Wind checker

## Before season | note=done at home
Shoot broadheads through bow
Check cams and cables
Verify sight tapes
Wax string
`,

  huntmuzzleloader: `
## Muzzleloader
Muzzleloader, sighted
Sling
Scope covers
Breech plug wrench

## Loading
Powder pellets
Saboted bullets | q=10
Primers, 209
Speed loaders | q=3
Capper or primer holder
Short starter
Ramrod, spare

## Cleaning
Breech plug grease
Cleaning jags
Patches | q=50
Solvent
Bore brush
Nipple pick
Paper towels

## In the field
Rangefinder
Shooting sticks
Rain cover for muzzle | when=rain
Spare primer holder
Unloading tool or discharger
`,

  huntrifle: `
## Rifle
Rifle, zeroed
Sling
Scope caps
Bipod
Suppressor | note=paperwork in truck
Rifle case, soft
Hard case for travel

## Ammo
Hunting ammo, 2 boxes
Ammo pouch or cuff
Spare magazine

## Optics check
Confirm zero at 100 and 200
Ballistic card printed
Scope rings torque check
Lens cloth

## Cleaning kit
Bore snake
Cleaning rod
Patches and jag
Bore solvent
Gun oil
Rust preventative wipe
Chamber flag

## Shooting aids
Shooting sticks, tripod
Rear bag
Rangefinder
Wind meter
`,

  huntuniversal: `
## Knives & processing
Fixed-blade knife
Replaceable-blade knife
Blades, spare | q=12
Knife sharpener
Bone saw
Game bags | q=4
Nitrile gloves | q=6
Paracord, 50 ft
Zip-top bags for heart and liver
Gambrel and hoist

## Legal
Hunting license
Tags
Unit and boundary map
Regulations booklet
Landowner permission slip
Tag tie or zip ties

## Packs
Day pack
Meat hauler frame
Rain cover | when=rain
Water bladder
Headlamp and spare batteries
Toilet paper
Fire starter
Survival kit

## Optics & nav
Binoculars and bino harness
Rangefinder
GPS or phone with offline maps
Compass

## Clothing
Blaze orange vest | when=blaze
Blaze orange hat | when=blaze
Base layers, merino
Insulated jacket
Rain shell | when=rain
Gloves, thin and warm
Gaiters | when=snow

## Game care
Cooler, 120 qt
Bags of ice | q=4
Tarp
Game cart
`,

  backpacking: `
## Shelter & sleep
Tent, 1-2 person
Tent stakes and guylines
Sleeping bag, 15F
Sleeping pad, insulated
Inflatable pillow

## Pack
Hunting pack, frame
Pack cover | when=rain
Dry bags | q=3
Trekking poles | when=hiking
Game bags | q=4

## Kitchen
Backpacking stove
Fuel canister | q=2
Pot and spoon
Lighter and backup
Freeze-dried meals | q=6
Water filter
Water bottles | q=2
Water purification tablets

## Clothing
Merino base layer, top and bottom
Puffy jacket
Rain shell and pants
Softshell pants
Warm hat and gloves
Camp socks
Sun hoodie | when=sun
Head net | when=bugs

## Safety
Satellite messenger
First-aid kit, ultralight
Blister kit
Headlamp
Battery bank
Knife
Map and compass
Bear spray
`,

  huntscouting: `
## Glassing
Binoculars
Spotting scope
Tripod with pan head
Phone scope adapter
Glassing seat pad

## Nav & notes
Onx or mapping app, offline
Marked paper map
Notebook
Waypoints list

## Ground work
Trail cameras to hang
Batteries and SD cards
Flagging tape
Hand pruners
Hiking boots
Trekking poles | when=hiking
Snake gaiters

## Pack
Day pack
Water, 3L
Lunch and snacks
Sunscreen | when=sun
Bug spray | when=bugs
Rain jacket | when=rain
`,

  huntwaterfowl: `
## Gun & shells
Shotgun, 12 ga
Choke tubes and wrench
Shotshells, steel | q=3 | note=boxes
Shell belt or shell box
Gun sock or floating case
Blind bag

## Decoys
Duck decoys | q=36
Goose decoys | q=24
Decoy weights
Motion decoy
Jerk string
Decoy bags | q=3
Decoy sled

## Blind
Layout blinds | q=2
Stubble or grass for blinds
Face masks
Blind stool
Dog blind or stand

## Wear
Waders
Wading staff
Waterproof jacket
Insulated gloves
Hand warmers | q=6
Neck gaiter
Headlamp

## Dog
Dog vest
Dog food and bowl
Dog first-aid
E-collar
Towel for dog

## Legal
Federal duck stamp
State waterfowl stamp
HIP certification
Plugged gun check
`,

  huntcalls: `
## Elk
Bugle tube
Diaphragm calls | q=4
Cow call, open reed
Call lanyard

## Turkey
Box call
Slate call and strikers | q=2
Mouth calls | q=4
Locator owl call
Crow call

## Predator
Electronic caller and remote
Rabbit distress call
Coyote howler
Squeaker

## Duck & goose
Duck call, single reed
Duck call, double reed
Goose flute
Whistle, pintail or teal
Lanyard, multi-call

## Deer
Grunt tube
Bleat can
Rattling antlers
Rattle bag
`,

  fishing: `
## Rods & reels
Spinning rods | q=3
Baitcasting rod
Fly rod, 5 wt
Kids' rod and reel | when=kids
Ice rods | q=2 | when=sxsIce
Rod sleeves | q=4

## Tackle
Tackle box, main
Hooks, assorted
Split shot and sinkers
Bobbers
Soft plastics
Spinners and spoons
Crankbaits
Jigs
Swivels and snaps
Leader and fluorocarbon line
Spare line spool

## Tools
Needle-nose pliers
Line clippers
Hook remover
Fish gripper
Landing net
Measuring board
Fillet knife
Stringer

## Bait
Nightcrawlers
Minnow bucket and aerator
PowerBait

## Ice fishing
Ice auger, charged | when=sxsIce
Ice scoop | when=sxsIce
Flasher or sonar | when=sxsIce
Tip-ups | q=5 | when=sxsIce
Portable shanty | when=sxsIce
Heater and propane | when=sxsIce
Ice picks, worn around neck | when=sxsIce
Spud bar | when=sxsIce

## Personal
Fishing license
Polarized sunglasses
Sun hat | when=sun
Life jackets | when=kids
`,

  campinggear: `
## Shelter
Family tent
Tent footprint
Tent stakes, spare | q=8
Mallet
Canopy, 10x10
Tarp and rope
Tent fan | when=sun
Screen house | when=bugs

## Sleep
Sleeping bags | q=2
Kids' sleeping bags | q=2 | when=kids
Air mattress and pump
Sleeping pads | q=2
Pillows | q=4
Extra blankets | when=snow

## Kitchen
Two-burner stove
Propane bottles | q=4
Cast iron skillet
Pot with lid
Dutch oven
Cooking utensils
Plates, bowls, cups | q=4
Silverware set
Cutting board and knife
Wash basin and soap
Coolers | q=2
Water jug, 7 gal
Trash bags

## Camp setup
Camp chairs | q=4
Kids' camp chairs | when=kids
Folding table
Lantern | q=2
Headlamps | q=4
Firewood
Hatchet
Fire starters
Roasting sticks | q=4

## Hygiene
Toilet paper
Camp toilet
Hand sanitizer
Baby wipes | when=kids
Solar shower
Bug spray | when=bugs
Sunscreen | when=sun
`,

  garagetools: `
## Hand tools
Socket set, SAE and metric
Wrench set, SAE and metric
Screwdriver set
Hammer and dead blow
Pry bars
Torque wrench, 1/2"
Hex and Torx keys
Pliers set
Tape measure

## Power tools
Cordless drill
Impact driver
1/2" impact wrench
Angle grinder
Reciprocating saw
Circular saw
Batteries and charger | q=4
Shop vac

## Automotive
Floor jack
Jack stands | q=4
Creeper
Oil drain pan
Oil filter wrench
Battery tender
Grease gun
OBD2 scanner

## Shop supplies
Shop towels
Brake cleaner
WD-40
Thread locker
Dielectric grease
Zip ties
Nitrile gloves

## Outdoor
Mower
String trimmer
Leaf blower
Snow blower | when=snow
Shovels and rakes
`,

  kitchenpantry: `
## Baking
Flour
Sugar, white and brown
Baking soda and powder
Yeast
Vanilla
Chocolate chips

## Staples
Rice
Pasta
Oats
Canned tomatoes | q=4
Canned beans | q=4
Broth | q=4
Peanut butter
Honey
Cooking oil and olive oil
Vinegar

## Spices
Salt and pepper
Garlic powder
Onion powder
Chili powder
Cumin
Smoked paprika
Italian seasoning
Game seasoning blend

## Game processing
Vacuum sealer
Vacuum bags, rolls | q=3
Meat grinder
Jerky gun
Butcher paper and tape
Sausage casings
Freezer inventory sheet

## Kitchen tools
Chef's knife
Boning knife
Knife sharpener
Cast iron skillet
Slow cooker
Smoker
`,

  storageseasonal: `
## Hunting season
Camo bins, by season
Scent-free storage bags
Decoy storage
Blind and stand storage
Calls bin
Treestand straps check

## Summer
Pool and beach toys | when=kids
Coolers
Kayaks and paddles
Life jackets
Sprinklers and hoses
Patio cushions

## Winter
Snow shovels
Ice melt
Ice scrapers | q=3
Sleds | when=kids
Winter boots
Ice fishing gear

## Holiday
Christmas lights
Tree stand
Ornaments bins
Halloween decor
Fall decor

## Maintenance
Fuel stabilizer for small engines
Winterize boat and SxS
Store batteries on tender
Rotate stored fuel
`,

  homeemergency: `
## Water & food
Water, 1 gal per person per day | q=12
Water purification tablets
Canned food, 2 weeks
Freeze-dried meals | q=12
Manual can opener
Pet food

## Power & light
Generator and fuel
Extension cords, heavy duty | q=2
Flashlights | q=4
Lanterns | q=2
Batteries, assorted
Hand-crank radio
Power bank, charged

## Medical
First-aid kit, large
Prescription meds, 2 weeks
Trauma kit
Kids' medicine | when=kids

## Tools & safety
Fire extinguishers | q=3
Utility shutoff wrench
Duct tape and plastic sheeting
Work gloves
Chainsaw and fuel
Tarps | q=2

## Documents
Copies of IDs and insurance
Cash, small bills
Emergency contact list
USB drive with key docs

## Comfort
Blankets | q=4
Wood stove fuel
Games and books | when=kids
`,

  housegames: `
## Card games
Deck of cards | q=2
Uno
Cribbage board
Phase 10
Skip-Bo

## Board games
Monopoly
Ticket to Ride
Catan
Sorry
Clue
Candy Land | when=kids

## Yard games
Cornhole boards and bags
Ladder toss
Giant Jenga
Frisbee
Football
Horseshoes

## Camp games
Dice and Yahtzee pads
Farkle
Travel Connect Four
Glow sticks | when=kids
Scavenger hunt cards | when=kids
Charades cards
`,

  rifles: `
## Big game
Bolt-action 6.5 Creedmoor | att=Scope, 4-16x44; Bipod; Sling; Suppressor | ammo=6.5 Creedmoor, 143 gr ELD-X
Bolt-action .300 Win Mag | att=Scope, 3-18x50; Sling; Muzzle brake | ammo=.300 Win Mag, 180 gr bonded
Lever-action .30-30 | att=Red dot; Sling | ammo=.30-30, 150 gr soft point
Youth .243 Win | when=kids | att=Scope, 3-9x40; Sling | ammo=.243 Win, 95 gr polymer tip

## Varmint
AR-15, .223 | att=Scope, 3-12x; Bipod; Sling | ammo=.223 Rem, 55 gr varmint

## Rimfire
Bolt-action .22 LR | att=Scope, 3-9x; Sling | ammo=.22 LR, 40 gr
`,

  muzzleloadersowned: `
## Muzzleloaders
Inline .50 cal muzzleloader | att=Scope, 3-9x40; Sling | ammo=Powder pellets, 50 gr; Saboted bullets, .50 cal 250 gr; 209 primers
Inline .45 cal muzzleloader | att=Scope, 2-7x32; Sling | ammo=Loose powder, 100 gr; Saboted bullets, .45 cal 195 gr; 209 primers

## Traditional
Sidelock .54 cal | att=Open sights | ammo=Round balls, .54 cal; Loose powder, 100 gr; Percussion caps, #11
`,

  bowsowned: `
## Compound
Compound bow, 70 lb | att=Sight, 5-pin; Drop-away rest; Stabilizer, 10"; Quiver | ammo=Arrows, 300 spine; Broadheads, 100 gr fixed; Broadheads, 100 gr mechanical
Backup compound bow, 60 lb | att=Sight, single-pin; Whisker biscuit rest; Quiver | ammo=Arrows, 340 spine; Broadheads, 100 gr fixed

## Crossbow
Crossbow | att=Scope, crossbow reticle; Cocking device; Quiver | ammo=Crossbow bolts, 20"; Broadheads, 100 gr mechanical

## Youth
Youth compound bow | when=kids | att=Sight, 3-pin; Whisker biscuit rest; Quiver | ammo=Youth arrows; Field points
`,

  handguns: `
## Carry
Compact 9mm | att=Red dot; IWB holster; Weapon light | ammo=9mm, 124 gr JHP
Subcompact 9mm | att=IWB holster | ammo=9mm, 124 gr JHP

## Woods
10mm Auto, full-size | att=Chest holster; Weapon light | ammo=10mm, 200 gr hard cast

## Plinking
.22 LR pistol | att=Red dot; Range holster | ammo=.22 LR, 40 gr
`,

  optics: `
## Binoculars
Binoculars, 10x42
Binoculars, 12x50
Compact binoculars, 8x32 | when=kids
Bino harness

## Spotting & range
Spotting scope, 20-60x
Tripod with pan head
Rangefinder, laser
Rangefinding binoculars

## Spare rifle scopes
Scope, 3-9x40
Scope, 4-16x50
Red dot, spare
Scope rings, spare set

## Thermal & night
Thermal monocular
Night vision monocular
Batteries, CR123 | q=6
`,

  ammo: `
## Rifle ammo
6.5 Creedmoor, 143 gr ELD-X | q=4 | note=boxes of 20
.300 Win Mag, 180 gr bonded | q=2
.30-30, 150 gr soft point | q=2
.243 Win, 95 gr polymer tip | q=2
.223 Rem, 55 gr varmint | q=5
.22 LR, 40 gr | q=10 | note=boxes of 50

## Handgun ammo
9mm, 124 gr JHP | q=4
9mm, 115 gr FMJ practice | q=10
10mm, 200 gr hard cast | q=2

## Shotshells
12 ga steel, 3" BB | q=4
12 ga steel, 3" #2 | q=4
12 ga TSS turkey loads
12 ga target loads, #8 | q=6
20 ga steel, #3 | when=kids

## Muzzleloader
Powder pellets, 50 gr | q=2
Loose powder, 100 gr
Saboted bullets, .50 cal 250 gr | q=2
Saboted bullets, .45 cal 195 gr
Round balls, .54 cal
209 primers | q=2
Percussion caps, #11

## Arrows & broadheads
Arrows, 300 spine | q=12
Arrows, 340 spine | q=6
Broadheads, 100 gr fixed | q=6
Broadheads, 100 gr mechanical | q=6
Crossbow bolts, 20" | q=6
Youth arrows | q=6
Field points | q=12
`,

  campmenu: `
## Breakfast
Breakfast burritos | note=eggs, sausage, potatoes, cheese, tortillas
Pancakes and bacon
Biscuits and gravy | note=canned biscuits, sausage, flour, milk
Oatmeal bar | note=oats, brown sugar, raisins, nuts
Egg and venison sausage skillet
Instant coffee and pastries

## Lunch
Deli sandwiches | note=bread, deli meat, cheese, mustard
Hot dogs and chips
Quesadillas on the griddle
Chili in a thermos
Pasta salad
Summer sausage and cheese

## Dinner
Foil-packet dinners | note=ground beef, potatoes, carrots, onion, butter
Venison backstrap and potatoes
Dutch oven chili
Walking tacos
Grilled burgers and corn
Spaghetti and garlic bread
Campfire pizza | note=pita, sauce, cheese, pepperoni

## Snacks
Trail mix | per=person
Jerky | per=day
Granola bars | per=person
Apples and oranges | per=day
S'mores kit
Chips and salsa
Popcorn

## Drinks
Water | per=person | note=1 gal per person per day
Coffee | per=day
Hot cocoa packets | per=person
Electrolyte packets | per=person
Juice boxes | per=person | when=kids
Sports drinks | per=day

## Pantry staples
Cooking oil
Butter
Salt and pepper
Seasoning blend
Coffee grounds
Sugar and creamer
Aluminum foil
Zip-top bags
Paper towels
Dish soap and sponge
Ketchup and mustard
Hot sauce
`,

  packing: `
## Clothes
Underwear | per=day
Socks, merino | per=day
T-shirts | per=day
Pants | q=2
Long-sleeve shirt | q=2
Shorts | when=sun
Belt
Hat

## Layers & outerwear
Fleece or hoodie
Puffy jacket
Rain jacket | when=rain
Rain pants | when=rain
Winter coat | when=snow
Warm gloves | when=snow
Beanie | when=snow
Sun hoodie | when=sun
Bug-proof shirt | when=bugs

## Footwear
Hiking boots
Camp shoes or sandals
Muck boots | when=rain
Insulated boots | when=snow
Gaiters | when=hiking

## Toiletries
Travel kit
Towel
Sunscreen | when=sun
Bug spray | when=bugs
Medications

## Sleep
Sleep clothes | per=night
Pillow
Earplugs
Eye mask

## Wife
Clothes bag | when=wife
Toiletry bag | when=wife
Jacket and layers | when=wife
Comfortable camp shoes | when=wife
Book or tablet | when=wife
Pillow and blanket | when=wife

## Kids
Kids' clothes | per=day | when=kids
Kids' socks | per=day | when=kids
Pajamas | per=night | when=kids
Kids' rain gear | when=rain
Kids' snow gear | when=snow
Swimsuits | when=sun
Favorite stuffed animal | when=kids
Tablet and headphones | when=kids
Coloring books and crayons | when=kids
Snacks bag | when=kids
`,
}
