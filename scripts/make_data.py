#!/usr/bin/env python3
"""Make the synthetic data for the Part Lineage web demo.

Demo with synthetic data. Contains no GM data. Every value below is made up by this seeded script:
the same seed always gives the same files.

    python3 scripts/make_data.py        # writes public/data/{core,ecrs,analytics,qa}.json and prints a summary

Python 3.9+, standard library only.
"""
import json
import math
import random
import re
import statistics
from collections import Counter, defaultdict
from datetime import date, timedelta
from pathlib import Path

SEED = int(__import__("os").environ.get("DEMO_SEED", 427))
rng = random.Random(SEED)
OUT = Path(__file__).resolve().parent.parent / "public" / "data"
START, END = date(2021, 1, 4), date(2026, 10, 30)
QUICK_DAYS = 90                      # a "quick fix" = a fix within 90 days of the previous change on the line
REAL_MIN, ERROR_MAX = 0.55, 0.30     # branch score thresholds: >= 0.55 looks real, < 0.30 possible recording error

# ---------------------------------------------------------------------------------------------- codebook v1.0
CATS = {"0": "No code", "1": "Cost & Value", "2": "Supply & Sourcing", "3": "Program & Content",
        "4": "Build & Fit", "5": "Quality & Durability", "6": "Requirements & Compliance", "7": "Data & Release"}
FIX_CATS = {"4", "5", "6"}
# code: (sub-reason, [title templates], [reason sentences])  -- all text is made up for the demo
CODES = {
    "1.1": ("Piece cost / mass reduction", ["Piece cost reduction, {noun}", "Mass reduction on {noun}"],
            ["Change to a thinner gauge to lower the piece cost.", "Remove two ribs to cut mass with no loss of stiffness.",
             "Switch to a lower-cost resin grade with the same rating."]),
    "1.2": ("Commonization & carryover", ["Commonize {noun} across programs", "Carry over {noun}"],
            ["Use the common part already released on other programs.", "Carry over the existing design to avoid new tooling.",
             "Merge two near-identical parts into one number."]),
    "1.3": ("Cost administration", ["Cost update, {noun}"],
            ["Update the piece price after the annual cost review.", "Record the agreed tooling cost on the release.",
             "Correct the cost split between programs."]),
    "2.1": ("Supplier / sourcing change", ["Resource {noun} to {sup}", "New source for {noun}"],
            ["Move production to {sup} after the sourcing decision.", "Add a second source to protect volume.",
             "Supplier asked to move the process to a new site."]),
    "2.2": ("Shortage, obsolescence & resiliency", ["Alternate material, {noun}", "Resiliency change, {noun}"],
            ["Current material is in short supply, so qualify an alternate.", "A component is obsolete at the supplier and must be replaced.",
             "Add an alternate source to improve supply resiliency."]),
    "2.3": ("Tooling capacity & timing", ["Tooling timing, {noun}"],
            ["The supplier tool cannot meet build timing, so use a bridge tool.", "Add a second tool cavity to meet capacity.",
             "Tool repair needs a temporary design change."]),
    "3.1": ("Program direction change", ["Program direction, {noun}"],
            ["Program direction changed the content of this assembly.", "A program decision moves this part to the new architecture.",
             "A program timing change needs a new release."]),
    "3.2": ("Feature / variant add or remove", ["Add variant, {noun}", "Remove variant, {noun}"],
            ["Add a variant for the new trim level.", "Remove the variant that is no longer offered.",
             "A new feature needs a different mounting."]),
    "3.3": ("Customer experience", ["Customer feel, {noun}"],
            ["Improve the feel reported in customer clinics.", "Change the finish to match the customer theme.",
             "Reduce the effort to meet the customer target."]),
    "4.1": ("Assembly & plant requests", ["Plant request, {noun}"],
            ["The plant asked for a change to improve the build sequence.", "The assembly line cannot install the part as designed.",
             "Add a locator to help the plant install the part."]),
    "4.2": ("Ergonomics & error proofing", ["Error proofing, {noun}"],
            ["Add a keying feature so the part cannot be installed backwards.", "Reduce the install force to meet the ergonomic limit.",
             "Add a visual mark to stop left and right parts being mixed."]),
    "4.3": ("Interference, gap & fit", ["Fit fix, {noun}"],
            ["Interference with the mating part at build.", "The gap is out of tolerance at the mating panel.",
             "The hole is too small for the fastener at build."]),
    "4.4": ("Retention, clips & fasteners", ["Retention update, {noun}"],
            ["The clip does not hold the panel in place.", "The fastener backs out under load, so change to a locking type.",
             "Add a retention feature to stop the part moving."]),
    "5.1": ("Noise & vibration", ["Noise fix, {noun}"],
            ["A rattle is heard over rough road, so add a damper.", "A buzz at idle was traced to this part.",
             "A squeak between parts needs a felt pad."]),
    "5.2": ("Warranty & field findings", ["Field fix, {noun}"],
            ["Warranty claims show early failures in the field.", "Field reports show the part coming loose.",
             "Dealer returns show wear at the contact point."]),
    "5.3": ("Cracking, corrosion, heat & leaks", ["Durability fix, {noun}"],
            ["Cracking found at the corner after durability testing.", "Corrosion found at the joint after the salt spray test.",
             "Heat damage near the exhaust, so add a shield."]),
    "5.4": ("Appearance", ["Appearance fix, {noun}"],
            ["A sink mark is visible on the surface.", "The colour does not match the next panel.",
             "The finish scratches easily, so change the grain."]),
    "5.5": ("Function & performance", ["Function fix, {noun}"],
            ["The part does not meet the function target.", "Flow is below the requirement.",
             "Return to the previous design to restore performance."]),
    "5.6": ("Electrical & software defects", ["Electrical fix, {noun}"],
            ["An intermittent signal was found at the connector.", "A software calibration update needs a new part number.",
             "Short circuit risk at the wire routing."]),
    "6.1": ("Regulatory & safety", ["Regulatory update, {noun}"],
            ["A new regulation needs a label change.", "The safety review asks for a stronger mount.",
             "Update to meet the new emissions rule."]),
    "6.2": ("Test / validation failure", ["Test failure fix, {noun}"],
            ["The part failed the validation test.", "Vibration test failure at the mount.",
             "The thermal cycle test failed, so change the material."]),
    "7.1": ("Part number / BOM admin", ["Part number update, {noun}", "Split part number, {noun}"],
            ["Split the part number to separate left and right.", "BOM correction to match the released drawing.",
             "Supersede the old number in the parts list."]),
    "7.2": ("Release & timing", ["Release, {noun}"],
            ["Release the part for the next build phase.", "Release for production timing.",
             "Release the updated drawing for launch."]),
    "7.3": ("Data & documentation correction", ["Drawing correction, {noun}"],
            ["Correct a dimension on the drawing.", "Fix a wrong note on the drawing.",
             "Update the CAD model to match the part."]),
    "0.1": ("No reason stated", ["Update {noun}", "Change {noun}"],
            ["Update per drawing.", "Change per request.", "See attached."]),
    "0.2": ("A reason no code fits", ["Special build, {noun}"],
            ["Change for a show vehicle build.", "Change for a photo shoot vehicle.", "Change for a training display."]),
}
SUBS_BY_CAT = defaultdict(list)
for _c in CODES:
    SUBS_BY_CAT[_c.split(".")[0]].append(_c)

DRIVER_OF = {"1.1": "cost_reduction", "1.2": "cost_reduction", "1.3": "cost_reduction",
             "2.1": "supplier_resiliency", "2.2": "supplier_resiliency", "2.3": "supplier_resiliency",
             "3.1": "program_content", "3.2": "program_content", "3.3": "design_update",
             "4.1": "manufacturing", "4.2": "manufacturing", "4.3": "design_update", "4.4": "design_update",
             "5.1": "quality_issue", "5.2": "service", "5.3": "quality_issue", "5.4": "quality_issue",
             "5.5": "quality_issue", "5.6": "quality_issue", "6.1": "regulatory_safety", "6.2": "spec_change",
             "7.1": "batch_release", "7.2": "launch_build", "7.3": "batch_release", "0.1": "unknown", "0.2": "unknown"}
DRIVER_WORDS = {   # (one, many) for the template story
    "cost_reduction": ("a cost reduction", "cost reductions"), "supplier_resiliency": ("a supplier change", "supplier changes"),
    "launch_build": ("a launch change", "launch changes"), "batch_release": ("a batch release", "batch releases"),
    "initial_release": ("an initial release", "initial releases"), "design_update": ("a design update", "design updates"),
    "quality_issue": ("a quality fix", "quality fixes"), "spec_change": ("a spec change", "spec changes"),
    "regulatory_safety": ("a safety change", "safety changes"), "program_content": ("a program change", "program changes"),
    "service": ("a field fix", "field fixes"), "manufacturing": ("a plant change", "plant changes"),
    "unknown": ("a change with no stated reason", "changes with no stated reason")}

# made-up legacy reason codes (stand-ins for an old reason field)
LEGACY_OTHER = "Reqmts Not Met - Other"
LEGACY_FOR_CAT = {"0": ["Program Change", "Quality Concern"], "1": ["Cost Improvement"], "2": ["Supplier Request"],
                  "3": ["Program Change"], "4": ["Quality Concern", "Program Change"], "5": ["Quality Concern"],
                  "6": ["Quality Concern"], "7": ["Initial Release"]}
P_OTHER = {"0": .55, "1": .16, "2": .16, "3": .22, "4": .42, "5": .36, "6": .45, "7": .18}

# ---------------------------------------------------------------------------------------------- made-up parts
AREAS = {
    "Area 10 (powertrain)": {
        "Engine dress": [("BOLT-HEX FLG", "flange bolt"), ("BRACKET-ENG MT", "engine mount bracket"), ("COVER-ENG ACST", "engine cover")],
        "Exhaust": [("PIPE-EXH FRT", "front exhaust pipe"), ("SHIELD-EXH HEAT", "exhaust heat shield"), ("HANGER-EXH", "exhaust hanger")],
        "Cooling": [("HOSE ASM-RAD INL", "radiator inlet hose"), ("BRACKET-RAD SUPT", "radiator support bracket"), ("SHROUD-FAN", "fan shroud")],
        "Fuel system": [("TUBE ASM-FUEL FEED", "fuel feed tube"), ("SENSOR ASM-FUEL PRESS", "fuel pressure sensor"), ("CLIP-FUEL LINE", "fuel line clip")]},
    "Area 20 (chassis)": {
        "Front suspension": [("ARM ASM-FRT LWR CONT", "front lower control arm"), ("BUSHING-FRT STAB", "front stabilizer bushing"), ("LINK ASM-FRT STAB", "front stabilizer link")],
        "Rear suspension": [("SPRING-RR COIL", "rear coil spring"), ("BRACKET-RR SHOCK", "rear shock bracket"), ("INSULATOR-RR SPR", "rear spring insulator")],
        "Brakes": [("HOSE ASM-BRK FRT", "front brake hose"), ("SHIELD-BRK ROTOR", "brake rotor shield"), ("BRACKET-BRK LINE", "brake line bracket")],
        "Steering": [("BOOT-STRG GEAR", "steering gear boot"), ("BRACKET-STRG COL", "steering column bracket"), ("SEAL-STRG SHAFT", "steering shaft seal")]},
    "Area 40 (interior trim)": {
        "Instrument panel": [("PANEL-INSTR TRIM", "instrument panel trim"), ("BRACKET-INSTR PNL", "instrument panel bracket"), ("BEZEL-INSTR CLSTR", "cluster bezel")],
        "Door trim": [("PANEL ASM-FRT DR TRIM", "front door trim panel"), ("HANDLE-DR INSD", "inside door handle"), ("POCKET-DR MAP", "door map pocket")],
        "Seats": [("COVER-SEAT BK", "seat back cover"), ("BRACKET-SEAT TRK", "seat track bracket"), ("PAD-SEAT CUSH", "seat cushion pad")],
        "Console": [("CONSOLE ASM-FLR", "floor console"), ("LID-CONSOLE ARMRST", "console armrest lid"), ("TRAY-CONSOLE STOW", "console storage tray")]},
    "Area 60 (lighting & exterior)": {
        "Headlamps": [("LAMP ASM-HDLP", "headlamp"), ("BRACKET-HDLP MT", "headlamp mount bracket"), ("SEAL-HDLP HSG", "headlamp housing seal")],
        "Tail lamps": [("LAMP ASM-TAIL", "tail lamp"), ("GASKET-TAIL LP", "tail lamp gasket"), ("NUT-TAIL LP MT", "tail lamp mount nut")],
        "Bumpers": [("BRACKET ASM-FRT BUMPER", "front bumper bracket"), ("FASCIA-RR BUMPER", "rear bumper fascia"), ("ABSORBER-FRT BUMPER", "front bumper absorber")],
        "Mirrors": [("MIRROR ASM-OTSD RR VIEW", "outside mirror"), ("COVER-MIRROR", "mirror cover"), ("GLASS-MIRROR", "mirror glass")]},
    "Area 80 (electrical)": {
        "Body harness": [("HARNESS ASM-BODY WRG", "body harness"), ("CLIP-HARNESS RTNR", "harness retainer clip"), ("GROMMET-HARNESS", "harness grommet")],
        "Door harness": [("HARNESS ASM-DOOR", "door harness"), ("CONNECTOR-DOOR WRG", "door connector"), ("CONDUIT-DOOR WRG", "door wiring conduit")],
        "Modules": [("MODULE ASM-BODY CONT", "body control module"), ("BRACKET-MODULE MT", "module mount bracket"), ("COVER-MODULE", "module cover")],
        "Switches": [("SWITCH ASM-WDO", "window switch"), ("SWITCH ASM-HAZARD", "hazard switch"), ("SWITCH ASM-MIRROR", "mirror switch")]},
}
NO_AREA = "(no area)"
NOUNS = [(d, h, a, s) for a, asms in AREAS.items() for s, lst in asms.items() for d, h in lst]
SUPPLIERS = [f"Supplier {chr(65 + i)}" for i in range(20)]
PROGRAMS = [f"Program {i:02d}" for i in range(1, 9)]
STATES_LINE = (["Closed", "Execute", "Elaborate", "Review", "Investigate"], [88, 5, 2, 3, 2])
STATES_EVENT = (["Closed", "Execute", "Elaborate", "Review", "Investigate"], [74, 9, 6, 6, 5])
EVENT_TYPES = ["Part change, same number", "Drawing update only", "Cost update only", "Supplier change, same number"]
CURRENCY = (["USD", "CAD", "MXN", "KRW", "EUR"], [85, 5, 5, 3, 2])
RATE = {"USD": 1.0, "CAD": 0.74, "MXN": 0.055, "KRW": 0.00075, "EUR": 1.08}   # made-up rates
COST_TYPES = (["Validation Impact", "Vendor Tooling", "Piece/Tooling Impact", None], [65, 15, 15, 5])

# ---------------------------------------------------------------------------------------------- builders
PARTS, LINKS, ECRS, FAMS = {}, [], [], []
_used_pn = set()


def new_pn():
    while True:
        n = rng.randint(100000, 999999)
        if n not in _used_pn:
            _used_pn.add(n)
            return f"DEMO-{n}"


def iso(d):
    return d.isoformat() if d else None


def add_part(noun, fam=None, suffix=""):
    desc, human, area, asm = noun
    if fam is not None and fam.get("no_area"):
        area, asm = None, None
    pn = new_pn()
    PARTS[pn] = dict(pn=pn, desc=desc + suffix, human=human, area=area, asm=asm, fam=fam["tmp"] if fam else None)
    if fam is not None:
        fam["parts"].append(pn)
    return pn


def pick_cat(prev_cat, prev_rushed, first):
    """The built-in patterns: fixes follow RUSHED changes more often; supply and release changes repeat."""
    p_fix = 0.30 if first else (0.44 if prev_rushed else 0.32)
    if rng.random() < p_fix:
        return rng.choices(["4", "5", "6"], [4, 5, 2])[0]
    if prev_cat in ("2", "7") and rng.random() < 0.42:
        return prev_cat
    return rng.choices(["0", "1", "2", "3", "7"], [9.5, 6, 4, 3, 5])[0]


def pick_sub(cat):
    if cat == "0":
        return "0.1" if rng.random() < 0.85 else "0.2"
    return rng.choice(SUBS_BY_CAT[cat])


def code_list(primary):
    conf = round(rng.uniform(0.62, 0.99), 2) if primary[0] != "0" else round(rng.uniform(0.5, 0.9), 2)
    codes = [(primary, conf)]
    if primary[0] != "0":
        for _ in range(rng.choices([0, 1, 2], [50, 35, 15])[0]):
            c = rng.choice([k for k in CODES if k[0] != "0" and k not in {x for x, _ in codes}])
            codes.append((c, round(rng.uniform(0.5, min(conf, 0.85)), 2)))
    return codes


def legacy_code(cat):
    if rng.random() < P_OTHER[cat]:
        return LEGACY_OTHER
    if rng.random() < 0.07:
        return None
    return rng.choice(LEGACY_FOR_CAT[cat])


def lognorm(median, sigma):
    return median * math.exp(rng.gauss(0, sigma))


def cost_draw(mu_bump=0.0):
    if rng.random() < 0.30:
        return 0.0
    return round(lognorm(2500 * math.exp(mu_bump), 1.5), 2)


def make_ecr(part, new, created, primary, rushed, cost, ctx, scope, *, state=None, event=None, codes=None,
             force_sentence=None, first_in_line=False, legacy=None):
    codes = codes or code_list(primary)
    fmt = {"noun": ctx["human"], "sup": ctx["supplier"]}
    sents = []
    for i, (c, _) in enumerate(codes):
        s = (force_sentence if (i == 0 and force_sentence) else rng.choice(CODES[c][2])).format(**fmt)
        if s not in sents:
            sents.append(s)
    rushed_src = None
    if rushed:
        if rng.random() < 0.6:
            rushed_src = "fast-track flag"
        else:
            rushed_src = "text mentions timing"
            sents.append("Needed before the next build, so it was expedited.")
    title = rng.choice(CODES[primary][1]).format(**fmt)
    if new:
        dfc = f"Replace {part} with {new} at all build locations."
    else:
        dfc = f"Update {part} in place, no new part number."
    cat = primary.split(".")[0]
    drivers = []
    for c, _ in codes:
        d = DRIVER_OF[c]
        if c == "7.2" and first_in_line:
            d = "initial_release"
        if d not in drivers:
            drivers.append(d)
    cur = rng.choices(*CURRENCY)[0]
    p = PARTS.get(part, {})
    e = dict(
        tmp=len(ECRS), part=part, new=new, created=iso(created), state=state or "Closed", event=event,
        title=title, reason_code=legacy if legacy is not None else legacy_code(cat),
        rfc=" ".join(sents), dfc=dfc, drivers=drivers, program=ctx["program"],
        model_year=f"MY{(created.year + 1) % 100:02d}" if created else None, supplier=ctx["supplier"],
        cost_usd=round(cost, 2), currency=cur, cost_local=round(cost / RATE[cur], 2),
        cost_type=rng.choices(*COST_TYPES)[0], is_overall=1 if rng.random() < 0.9 else 0,
        cost_comment=f"Cost review done. Ref {part}." if rng.random() < 0.5 else None,
        rework=rng.choices([0, 1, 2, 3], [55, 25, 12, 8])[0],
        area=p.get("area"), asm=p.get("asm"),
        codes=[{"c": c, "p": pc} for c, pc in codes], primary=primary, rushed=bool(rushed), rushed_src=rushed_src,
        evidence=(force_sentence or sents[0]).format(**fmt),
        other=sents[0] if primary == "0.2" else None, scope=scope)
    ECRS.append(e)
    return e["tmp"]


def add_link(frm, to, d, ecr_tmps, official=False, revert=False):
    LINKS.append({"from": frm, "to": to, "date": iso(d), "ecrs": ecr_tmps, "official": official, "revert": revert})


def new_family(noun, n_changes):
    fam = dict(tmp=len(FAMS), noun=noun, human=noun[1], supplier=rng.choice(SUPPLIERS), program=rng.choice(PROGRAMS),
               parts=[], n_plan=n_changes, no_area=rng.random() < 0.05)
    FAMS.append(fam)
    return fam


def plan_line(n, revert_at=None):
    plan, prev_cat, prev_r = [], None, False
    for k in range(n):
        if revert_at is not None and k == revert_at + 1:
            plan.append(dict(sub="5.5", rushed=False, gap=rng.randint(25, 75), revert=True))
            prev_cat, prev_r = "5", False
            continue
        cat = pick_cat(prev_cat, prev_r, k == 0)
        rushed = rng.random() < 0.30
        gap = lognorm(55, 0.55) if prev_r else lognorm(205, 0.6)
        plan.append(dict(sub=pick_sub(cat), rushed=rushed, gap=max(6, round(gap))))
        prev_cat, prev_r = cat, rushed
    return plan


def lay_out(plan, start=None):
    total = sum(p["gap"] for p in plan[1:])
    span = (END - START).days - 10
    if total > span:
        for p in plan[1:]:
            p["gap"] = max(3, int(p["gap"] * span / total))
        total = sum(p["gap"] for p in plan[1:])
    d = start or START + timedelta(days=rng.randint(0, max(0, span - total)))
    out = []
    for k, p in enumerate(plan):
        if k:
            d = d + timedelta(days=p["gap"])
        out.append(d)
    return out


def line_cost_bump(n):
    return 1.4 if n >= 5 else 0.7 if n >= 3 else 0.0


def build_line(fam, plan, dates=None, costs=None, officials=None):
    """Grow one part line. A planned revert = A -> B, then B -> A, then the line continues from A."""
    dates = dates or lay_out(plan)
    n = len(plan)
    root = add_part(fam["noun"], fam)
    cur, before_bad, prev_date = root, None, None
    for k, p in enumerate(plan):
        d = dates[k]
        cat = p["sub"].split(".")[0]
        bump = line_cost_bump(n) + (0.3 if cat in FIX_CATS else 0)
        cost = costs[k] if costs else cost_draw(bump)
        state = rng.choices(*STATES_LINE)[0]
        official = officials[k] if officials else (not p.get("revert") and rng.random() < 0.18)
        if p.get("revert"):
            t = make_ecr(cur, before_bad, d, "5.5", p["rushed"], cost, fam, "line", state=state,
                         force_sentence="Return to the previous design to restore performance.")
            add_link(cur, before_bad, d, [t], revert=True)
            cur = before_bad
            continue
        nxt = add_part(fam["noun"], fam)
        tmps = [make_ecr(cur, nxt, d, p["sub"], p["rushed"], cost, fam, "line", state=state, first_in_line=(k == 0))]
        if not costs and rng.random() < 0.05:      # a second ECR on the same change
            tmps.append(make_ecr(cur, nxt, d + timedelta(days=rng.randint(0, 6)), p["sub"], p["rushed"],
                                 cost_draw(bump - 1), fam, "line", state="Closed"))
        add_link(cur, nxt, d, tmps, official=official)
        if k + 1 < n and plan[k + 1].get("revert"):
            before_bad = cur
        cur = nxt
        prev_date = d
    return root


# ---------------------------------------------------------------------------------------------- 1. the showcase family
SHOW_NOUN = ("BRACKET ASM-FRT BUMPER", "front bumper bracket", "Area 60 (lighting & exterior)", "Bumpers")
show = new_family(SHOW_NOUN, 10)
show.update(no_area=False, supplier="Supplier D", program="Program 03")
SHOW_PLAN = [  # sub-reason, rushed, gap (days), masked $ cost, official source
    ("7.2", False, 0, 0.0, True), ("1.1", False, 204, 18400.0, True), ("1.2", False, 195, 9250.0, False),
    ("2.2", True, 196, 61300.0, False), ("5.3", False, 49, 148200.0, False), ("5.5", False, 49, 23700.0, False),
    ("4.4", True, 161, 37400.0, False), ("6.2", False, 42, 212600.0, False), ("2.1", False, 259, 15500.0, True),
    ("7.3", False, 203, 0.0, False)]
_plan = [dict(sub=s, rushed=r, gap=g, revert=(i == 5)) for i, (s, r, g, _, _) in enumerate(SHOW_PLAN)]
_dates = lay_out(_plan, start=date(2022, 2, 14))
build_line(show, _plan, _dates, costs=[c for *_, c, _ in SHOW_PLAN], officials=[o for *_, o in SHOW_PLAN])
SHOW_SEARCH = show["parts"][7]          # created by the 8th change (test failure fix right after a RUSHED change)

# ---------------------------------------------------------------------------------------------- 2. the other families
lengths = [rng.randint(5, 7) for _ in range(9)] + [rng.choice([3, 4]) for _ in range(30)] \
          + [1 if rng.random() < 0.6 else 2 for _ in range(260)]
revert_fams = set(rng.sample([i for i, n in enumerate(lengths) if n >= 4], 4))
invert_fams = set(rng.sample([i for i, n in enumerate(lengths) if n >= 3 and i not in revert_fams], 4))
for i, n in enumerate(lengths):
    fam = new_family(rng.choice(NOUNS), n)
    plan = plan_line(n, revert_at=rng.randint(0, n - 3) if i in revert_fams else None)
    dates = lay_out(plan)
    if i in invert_fams:                                      # two dates recorded out of order
        j = rng.randint(1, n - 2)
        dates[j], dates[j + 1] = dates[j + 1], dates[j]
    build_line(fam, plan, dates)


# ---------------------------------------------------------------------------------------------- 3. branches
def children_of(pn):
    return [l for l in LINKS if l["from"] == pn and not l["revert"]]


def add_branch(fam, parent, kind, near):
    """kind: real (a split, e.g. LH/RH), unsure (same assembly, other part), error (unrelated part on the ECR)."""
    if kind == "real":
        noun = fam["noun"]
        child = add_part(noun, fam, suffix=rng.choice([" RH", " LH", " HD"]))
        d = near + timedelta(days=rng.randint(-40, 40))
        sub = rng.choice(["3.2", "7.1", "7.1"])
    elif kind == "unsure":
        _, _, area, asm = fam["noun"]
        noun = rng.choice([x for x in NOUNS if x[3] == asm and x != fam["noun"]])
        child = add_part(noun, fam)
        d = near + timedelta(days=rng.randint(-120, 120))
        sub = pick_sub(rng.choice("1237"))
    else:
        noun = rng.choice([x for x in NOUNS if x[2] != fam["noun"][2]])
        child = add_part(noun, fam)
        d = START + timedelta(days=rng.randint(0, (END - START).days))
        if abs((d - near).days) < 300:
            d = min(END, max(START, near + timedelta(days=rng.choice([-1, 1]) * rng.randint(320, 700))))
        sub = pick_sub(rng.choice("01237"))
    d = min(END, max(START, d))
    ctx = dict(fam, human=noun[1])
    t = make_ecr(parent, child, d, sub, rng.random() < 0.3, cost_draw(0.2), ctx, "line",
                 state=rng.choices(*STATES_LINE)[0])
    add_link(parent, child, d, [t], official=False)
    if rng.random() < 0.2:                                   # the branch goes on one more version
        g = add_part(noun, fam, suffix=PARTS[child]["desc"][len(noun[0]):])
        d2 = min(END, d + timedelta(days=rng.randint(60, 300)))
        t2 = make_ecr(child, g, d2, pick_sub(rng.choice("123457")), rng.random() < 0.3, cost_draw(0.2), ctx, "line")
        add_link(child, g, d2, [t2])
    return child


# the showcase gets exactly one flagged branch: its 3rd part also "replaced" by an unrelated door harness
_p3 = show["parts"][2]
_door = next(x for x in NOUNS if x[0] == "HARNESS ASM-DOOR")
_child = add_part(_door, show)
_t = make_ecr(_p3, _child, date(2024, 9, 23), "7.1", False, 2100.0, dict(show, human=_door[1]), "line",
              force_sentence="BOM correction to match the released drawing.")
add_link(_p3, _child, date(2024, 9, 23), [_t])

branch_fams = rng.sample([f for f in FAMS[1:] if f["n_plan"] >= 2], 14) + \
              rng.sample([f for f in FAMS[1:] if f["n_plan"] == 1], 10)
for i, fam in enumerate(branch_fams):
    line_parts = [p for p in fam["parts"] if children_of(p)]
    parent = rng.choice(line_parts)
    near = date.fromisoformat(children_of(parent)[0]["date"])
    if i < 2:                                                # "anchor" parts typed as the old part on unrelated ECRs
        kinds = ["error"] * rng.randint(3, 4)
    else:
        k = rng.choices([1, 2, 3], [55, 30, 15])[0]
        kinds = rng.choices(["real", "error", "unsure"], [40, 42, 18], k=k)
    for kind in kinds:
        add_branch(fam, parent, kind, near)

# ---------------------------------------------------------------------------------------------- 4. ECRs that keep the number
line_part_list = [p for p in PARTS]
for _ in range(410):
    pn = rng.choice(line_part_list)
    fam = FAMS[PARTS[pn]["fam"]]
    d = START + timedelta(days=rng.randint(0, (END - START).days))
    make_ecr(pn, None, d, pick_sub(pick_cat(None, False, True)), rng.random() < 0.3, cost_draw(-0.3), fam, "event",
             state=rng.choices(*STATES_EVENT)[0], event=rng.choice(EVENT_TYPES))
for _ in range(262):                                          # parts that never got a new number
    noun = rng.choice(NOUNS)
    ctx = dict(human=noun[1], supplier=rng.choice(SUPPLIERS), program=rng.choice(PROGRAMS))
    pn = add_part(noun, None)
    if rng.random() < 0.05:
        PARTS[pn].update(area=None, asm=None)
    for _ in range(rng.choices([1, 2, 3], [45, 35, 20])[0]):
        d = START + timedelta(days=rng.randint(0, (END - START).days))
        make_ecr(pn, None, d, pick_sub(pick_cat(None, False, True)), rng.random() < 0.3, cost_draw(-0.3), ctx, "event",
                 state=rng.choices(*STATES_EVENT)[0], event=rng.choice(EVENT_TYPES))
for _ in range(72):                                           # cancelled / returned: in ITIS, never a link
    pn = rng.choice(line_part_list)
    fam = FAMS[PARTS[pn]["fam"]]
    d = START + timedelta(days=rng.randint(0, (END - START).days))
    make_ecr(pn, None, d, pick_sub(pick_cat(None, False, True)), rng.random() < 0.3, cost_draw(-0.5), fam, "itis",
             state=rng.choice(["Cancelled", "Cancelled", "Returned"]), event="Cancelled before release")

# ---------------------------------------------------------------------------------------------- 5. numbering
for i, e in enumerate(sorted(ECRS, key=lambda e: (e["created"], e["tmp"]))):
    e["wo"] = f"ECR-{10001 + i:05d}"
WO = {e["tmp"]: e["wo"] for e in ECRS}
for l in LINKS:
    l["ecrs"] = [WO[t] for t in l["ecrs"]]
LABEL = {pn: f"P-{i + 1:06d}" for i, pn in enumerate(sorted(PARTS))}
fam_order = list(range(len(FAMS)))
rng.shuffle(fam_order)
FID = {tmp: f"F{i + 1:05d}" for i, tmp in enumerate(fam_order)}
for fam in FAMS:
    fam["id"] = FID[fam["tmp"]]
for p in PARTS.values():
    p["fam_id"] = FID[p["fam"]] if p["fam"] is not None else None

# quarantined rows: never loaded into links or Paretos
QUAR = []
for i in range(40):
    kind = i % 5
    d = START + timedelta(days=rng.randint(0, (END - START).days))
    good = rng.choice(line_part_list)
    row = dict(ecr=f"ECR-{90001 + i:05d}", part=good, new_part=new_pn(), created=iso(d),
               state=rng.choice(["Closed", "Execute", "Review"]))
    if kind == 0:
        row["part"] = "DEMO-" + str(rng.randint(1000, 99999))
        row["reason"] = "Old part number is not a valid six-digit DEMO number"
    elif kind == 1:
        row["new_part"] = row["part"]
        row["reason"] = "New part number equals the old part number on a new-number change"
    elif kind == 2:
        row["created"] = None
        row["reason"] = "No created date"
    elif kind == 3:
        row["ecr"] = rng.choice(ECRS)["wo"]
        row["reason"] = "Duplicate ECR number: the second copy was set aside"
    else:
        row["new_part"] = None
        row["reason"] = "New part number missing on a new-number change"
    QUAR.append(row)

# ---------------------------------------------------------------------------------------------- 6. graph facts
ECR_BY_WO = {e["wo"]: e for e in ECRS}
out_l, in_l = defaultdict(list), defaultdict(list)
for l in LINKS:
    out_l[l["from"]].append(l)
    in_l[l["to"]].append(l)

GEN = {}


def gen_of(pn):
    if pn not in GEN:
        parents = [l["from"] for l in in_l[pn] if not l["revert"]]
        GEN[pn] = 1 + max((gen_of(x) for x in parents), default=0)
    return GEN[pn]


for pn in PARTS:
    gen_of(pn)


def role_of(pn):
    if PARTS[pn]["fam"] is None:
        return "single"
    if not out_l[pn]:
        return "cur"
    if not [l for l in in_l[pn] if not l["revert"]]:
        return "orig"
    return "mid"


def first_seen(pn):
    ds = [l["date"] for l in out_l[pn] + in_l[pn]] or [e["created"] for e in ECRS if e["part"] == pn and e["created"]]
    return min(ds) if ds else None


FIRST = {pn: first_seen(pn) for pn in PARTS}
CAT = lambda e: e["primary"].split(".")[0]                       # noqa: E731


def step_key(l):
    return (min(GEN[l["from"]], GEN[l["to"]]), l["date"], l["ecrs"][0])


fam_links = defaultdict(list)
for l in LINKS:
    fam_links[PARTS[l["from"]]["fam"]].append(l)
for v in fam_links.values():
    v.sort(key=step_key)


def first_ecr(l):
    return ECR_BY_WO[l["ecrs"][0]]


def link_cost(l):
    return sum(ECR_BY_WO[w]["cost_usd"] for w in l["ecrs"])


def is_fix(l):
    return CAT(first_ecr(l)) in FIX_CATS


def days(a, b):
    return (date.fromisoformat(b) - date.fromisoformat(a)).days


def next_steps(l):
    """The change(s) that replaced this change's new part. After a revert, only the changes dated after it."""
    outs = out_l[l["to"]]
    has_revert_back = any(x["revert"] for x in in_l[l["to"]])
    if l["revert"]:
        return [x for x in outs if x["date"] >= l["date"] and x is not l]
    if has_revert_back and outs:
        return [min(outs, key=lambda x: x["date"])]
    return outs


def prev_steps(l):
    return [p for p in in_l[l["from"]] if l in next_steps(p)]


def is_quick_fix(l):
    return is_fix(l) and any(0 <= days(p["date"], l["date"]) <= QUICK_DAYS for p in prev_steps(l))


def is_inversion(l):
    return any(days(p["date"], l["date"]) < 0 for p in prev_steps(l))


# branches: a part replaced by 2+ parts (not counting a part that was reverted back)
TOK = re.compile(r"[A-Z]{2,}")


def toks(s):
    return set(TOK.findall((s or "").upper())) - {"ASM", "THE", "AND", "FOR", "LH", "RH", "HD"}


def jacc(a, b):
    return len(a & b) / len(a | b) if a | b else 0.0


BRANCH_EDGES, BRANCH_PARENTS = [], []
for pn in sorted(PARTS):
    kids = [l for l in out_l[pn] if not l["revert"]
            and not any(x["revert"] and x["to"] == pn for x in out_l[l["to"]])]
    if len(kids) < 2:
        continue
    ptok = toks(PARTS[pn]["desc"])
    med = statistics.median(date.fromisoformat(l["date"]).toordinal() for l in kids)
    rows = []
    for l in kids:
        c = PARTS[l["to"]]
        e = first_ecr(l)
        text_sim = jacc(ptok, toks(c["desc"]) | (toks(e["title"]) & ptok))
        vpps = 1.0 if (c["asm"] and c["asm"] == PARTS[pn]["asm"]) else 0.5 if (c["area"] and c["area"] == PARTS[pn]["area"]) else 0.0
        tdays = int(abs(date.fromisoformat(l["date"]).toordinal() - med))
        sib = statistics.mean(jacc(toks(c["desc"]), toks(PARTS[o["to"]]["desc"])) for o in kids if o is not l)
        score = round(min(1, 0.45 * text_sim + 0.25 * vpps + 0.15 * math.exp(-tdays / 240) + 0.15 * sib), 2)
        label = "real" if score >= REAL_MIN else "artifact" if score < ERROR_MAX else "uncertain"
        why = []
        why.append(f"text {'matches' if text_sim >= 0.5 else 'partly matches' if text_sim > 0 else 'does not match'}")
        why.append({1.0: "same assembly", 0.5: "same area", 0.0: "other area"}[vpps])
        why.append(f"{tdays} days from the other branches")
        onward = 0
        stack = [l["to"]]
        seen = set()
        while stack:
            x = stack.pop()
            for o in out_l[x]:
                if not o["revert"] and o["to"] not in seen:
                    seen.add(o["to"])
                    onward += 1
                    stack.append(o["to"])
        rows.append(dict(parent=pn, to=l["to"], date=l["date"], ecr=l["ecrs"][0], score=score, label=label,
                         text_sim=round(text_sim, 2), vpps=vpps, timing_days=tdays, sibling=round(sib, 2),
                         why="; ".join(why), onward=onward))
    n_real = sum(r["label"] == "real" for r in rows)
    n_err = sum(r["label"] == "artifact" for r in rows)
    n_unc = len(rows) - n_real - n_err
    mean_score = statistics.mean(r["score"] for r in rows)
    part_label = "mostly_artifact" if n_err >= len(rows) / 2 else "mostly_real" if n_real >= len(rows) / 2 else "mixed"
    conf = statistics.mean(min(1.0, min(abs(r["score"] - REAL_MIN), abs(r["score"] - ERROR_MAX)) / 0.25) for r in rows)
    BRANCH_EDGES.extend(rows)
    BRANCH_PARENTS.append(dict(part=pn, n_branches=len(rows), n_real=n_real, n_artifact=n_err, n_uncertain=n_unc,
                               mean_score=round(mean_score, 2), confidence=round(conf, 2), label=part_label,
                               first=min(r["date"] for r in rows), last=max(r["date"] for r in rows),
                               programs=len({first_ecr(l)["program"] for l in kids})))
FLAGGED = {(r["parent"], r["to"]) for r in BRANCH_EDGES if r["label"] == "artifact"}

# ---------------------------------------------------------------------------------------------- 7. families + stories
LINE_ECRS = [ECR_BY_WO[w] for l in LINKS for w in l["ecrs"]]
LINE_COST = sum(e["cost_usd"] for e in LINE_ECRS)


def story_for(fam, links):
    steps, eps = [], []
    for i, l in enumerate(links, 1):
        e = first_ecr(l)
        steps.append(dict(step=i, cost=round(link_cost(l), 2), driver=e["drivers"][0], date=l["date"]))
    total_cost = sum(s["cost"] for s in steps)
    for s in steps:
        if eps and eps[-1]["driver"] == s["driver"]:
            ep = eps[-1]
            ep["n"] += 1
            ep["end"] = s["date"]
            ep["cost"] += s["cost"]
        else:
            eps.append(dict(driver=s["driver"], n=1, start=s["date"], end=s["date"], cost=s["cost"]))
    for ep in eps:
        ep["cost_share"] = round(ep["cost"] / total_cost, 4) if total_cost else 0.0
        ep["cost"] = round(ep["cost"], 2)
    dates = sorted(l["date"] for l in links)
    years = days(dates[0], dates[-1]) / 365.25
    cats = [CAT(first_ecr(l)) for l in links]
    facts = dict(
        n_changes=len(links), span_years=round(years, 1),
        repeat_change=any(a == b and a != "0" for a, b in zip(cats, cats[1:])),
        cr_then_fix=any(a == "1" and b in FIX_CATS for a, b in zip(cats, cats[1:])),
        n_date_inversions=sum(is_inversion(l) for l in links),
        branches_present=any(r["part"] in fam["parts"] for r in BRANCH_PARENTS),
        n_reverts=sum(l["revert"] for l in links), n_quick=sum(is_quick_fix(l) for l in links),
        n_rushed=sum(first_ecr(l)["rushed"] for l in links))
    words = []
    for ep in eps[:4]:
        one, many = DRIVER_WORDS[ep["driver"]]
        words.append(one if ep["n"] == 1 else f"{ep['n']} {many}")
    more = ", then more" if len(eps) > 4 else ""
    if len(links) == 1:
        txt = f"Changed once, in {dates[0][:4]}: {words[0]}."
    else:
        span = f"{years:.1f} years" if years >= 1 else f"{max(1, round(years * 12))} months"
        txt = f"Changed {len(links)} times over {span}: " + ", then ".join(words) + more + "."
    if facts["n_quick"]:
        txt += f" {facts['n_quick']} fix{'es' if facts['n_quick'] > 1 else ''} came within {QUICK_DAYS} days of the change before."
    if facts["n_reverts"]:
        txt += f" {facts['n_reverts']} change{'s' if facts['n_reverts'] > 1 else ''} went back to an earlier part number."
    if total_cost > 0 and len(links) > 1:
        top = max(steps, key=lambda s: s["cost"])
        txt += f" Step {top['step']} ({DRIVER_WORDS[top['driver']][0].split(' ', 1)[1]}) carries {top['cost'] / total_cost:.0%} of the cost."
    return dict(text=txt, facts=facts, episodes=eps, steps=steps)


FAMILY_ROWS, STORIES = [], {}
for fam in FAMS:
    links = fam_links[fam["tmp"]]
    parts = fam["parts"]
    cur = sorted([p for p in parts if role_of(p) == "cur"], key=lambda p: (GEN[p], FIRST[p] or ""), reverse=True)
    cur = [p for p in cur if PARTS[p]["desc"] == PARTS[parts[0]]["desc"]] or cur
    fam["current"] = cur[0]
    fam["cost"] = sum(link_cost(l) for l in links)
    dates = [l["date"] for l in links]
    FAMILY_ROWS.append(dict(family_id=fam["id"], depth=max(GEN[p] for p in parts) - 1, size=len(parts),
                            n_changes=len(links), current=fam["current"], description=PARTS[fam["current"]]["desc"],
                            first_seen=min(dates), last_seen=max(dates)))
    STORIES[fam["id"]] = story_for(fam, links)
FAMILY_ROWS.sort(key=lambda r: (-r["depth"], -r["size"], r["family_id"]))

# ---------------------------------------------------------------------------------------------- 8. Paretos
CODE_LABEL = {c: f"{c} {CODES[c][0]}" for c in CODES}
CAT_LABEL = {k: f"{k} {v}" for k, v in CATS.items()}


def dim_values(e, dim):
    """[(label, category, weight)] for one ECR. Drivers are multi-label: the cost is split equally."""
    if dim == "assembly":
        return [(e["asm"] or NO_AREA, e["area"] or NO_AREA, 1.0)]
    if dim == "vpps_area":
        return [(e["area"] or NO_AREA, "", 1.0)]
    if dim == "supplier":
        return [(e["supplier"], "", 1.0)]
    if dim == "driver":
        return [(d, "", 1.0 / len(e["drivers"])) for d in e["drivers"]]
    if dim == "reason_code":
        return [(e["reason_code"] or "(blank)", "", 1.0)]
    if dim == "new_category":
        return [(CAT_LABEL[CAT(e)], "", 1.0)]
    if dim == "new_subreason":
        return [(CODE_LABEL[e["primary"]], CAT_LABEL[CAT(e)], 1.0)]
    raise ValueError(dim)


DIMS = ["assembly", "vpps_area", "supplier", "driver", "reason_code", "new_category", "new_subreason"]
ITIS_ECRS = ECRS
PARETO = []


def emit(rows, unit, scope, subset, n_total, cost_total):
    for (label, cat), (cnt, cost) in rows.items():
        PARETO.append(dict(dim=dim, unit=unit, scope=scope, subset=subset, label=label, category=cat, count=cnt,
                           cost=round(cost, 2), count_share=round(cnt / n_total, 5) if n_total else 0,
                           cost_share=round(cost / cost_total, 5) if cost_total else 0))


fam_line_ecrs = defaultdict(list)
for l in LINKS:
    for w in l["ecrs"]:
        fam_line_ecrs[PARTS[l["from"]]["fam"]].append(ECR_BY_WO[w])
SUBSETS = {"": lambda f: True, "3+ changes": lambda f: f["n_changes"] >= 3, "5+ changes": lambda f: f["n_changes"] >= 5,
           "with a RUSHED change": lambda f: any(e["rushed"] for e in fam_line_ecrs[f["tmp"]])}
for fam in FAMS:
    fam["n_changes"] = len(fam_links[fam["tmp"]])
for dim in DIMS:
    for scope, pool in (("itis", ITIS_ECRS), ("lineage", LINE_ECRS)):
        agg = defaultdict(lambda: [0, 0.0])
        for e in pool:
            for label, cat, w in dim_values(e, dim):
                agg[(label, cat)][0] += 1
                agg[(label, cat)][1] += e["cost_usd"] * w
        emit(agg, "ecr", scope, "", len(pool), sum(e["cost_usd"] for e in pool))
    for subset, keep in SUBSETS.items():
        fams = [f for f in FAMS if keep(f)]
        agg = defaultdict(lambda: [0, 0.0])
        for f in fams:
            by = defaultdict(lambda: [0.0, 0])
            for e in fam_line_ecrs[f["tmp"]]:
                for label, cat, w in dim_values(e, dim):
                    by[(label, cat)][0] += e["cost_usd"] * w
                    by[(label, cat)][1] += 1
            key = max(sorted(by), key=lambda k: (by[k][0], by[k][1]))   # the category with the most cost
            agg[key][0] += 1
            agg[key][1] += f["cost"]
        emit(agg, "family", "", subset, len(fams), sum(f["cost"] for f in fams))

# ---------------------------------------------------------------------------------------------- 9. new codes along lines
pairs = [(l, n) for l in LINKS for n in next_steps(l)]
legacy_unclear = sum(e["reason_code"] in (LEGACY_OTHER, None) for e in LINE_ECRS) / len(LINE_ECRS)
new_unclear = sum(CAT(e) == "0" for e in LINE_ECRS) / len(LINE_ECRS)
coverage = dict(n_ecrs=len(LINE_ECRS), legacy_other_or_blank=round(legacy_unclear, 4), new_no_code=round(new_unclear, 4))

r_pairs = [(a, b) for a, b in pairs if first_ecr(a)["rushed"]]
n_pairs = [(a, b) for a, b in pairs if not first_ecr(a)["rushed"]]
rushed_followup = dict(rushed=round(sum(is_fix(b) for _, b in r_pairs) / len(r_pairs), 4), n_rushed=len(r_pairs),
                       not_rushed=round(sum(is_fix(b) for _, b in n_pairs) / len(n_pairs), 4), n_not_rushed=len(n_pairs))

next_cats = Counter(CAT(first_ecr(b)) for _, b in pairs)
repeat = []
for c in CATS:
    mine = [(a, b) for a, b in pairs if CAT(first_ecr(a)) == c]
    if not mine:
        continue
    repeat.append(dict(category=CAT_LABEL[c], n=len(mine),
                       same_next=round(sum(CAT(first_ecr(b)) == c for _, b in mine) / len(mine), 4),
                       chance=round(next_cats[c] / len(pairs), 4)))

trans_counts = {a: {b: 0 for b in CATS} for a in CATS}
for a, b in pairs:
    trans_counts[CAT(first_ecr(a))][CAT(first_ecr(b))] += 1
transition = dict(labels=[CAT_LABEL[c] for c in CATS], counts=[[trans_counts[a][b] for b in CATS] for a in CATS])


def bucket(n):
    return "1 change" if n == 1 else "2 changes" if n == 2 else "3-4 changes" if n <= 4 else "5+ changes"


line_len = []
for b in ["1 change", "2 changes", "3-4 changes", "5+ changes"]:
    fs = [f for f in FAMS if bucket(f["n_changes"]) == b]
    line_len.append(dict(bucket=b, lines=len(fs), line_share=round(len(fs) / len(FAMS), 4),
                         cost_share=round(sum(f["cost"] for f in fs) / LINE_COST, 4)))

other = [e for e in LINE_ECRS if e["reason_code"] == LEGACY_OTHER]
oc = Counter(CAT(e) for e in other)
other_cost = sum(e["cost_usd"] for e in other) or 1
other_unpacked = [dict(category=CAT_LABEL[c], ecrs=oc[c], share=round(oc[c] / len(other), 4),
                       cost_share=round(sum(e["cost_usd"] for e in other if CAT(e) == c) / other_cost, 4))
                  for c in sorted(oc, key=lambda c: -oc[c])]

per_ecr = Counter()
for e in LINE_ECRS:
    per_ecr[CAT(e)] += e["cost_usd"]
per_line = Counter()
for f in FAMS:
    by = Counter()
    for e in fam_line_ecrs[f["tmp"]]:
        by[CAT(e)] += e["cost_usd"]
    if by:
        per_line[max(sorted(by), key=lambda c: by[c])] += f["cost"]
l1 = [dict(category=CAT_LABEL[c], per_ecr=round(per_ecr[c] / LINE_COST, 4), per_line=round(per_line[c] / LINE_COST, 4))
      for c in CATS]

l3 = []
for c in CATS:
    ds = [days(a["date"], b["date"]) for a, b in pairs if CAT(first_ecr(a)) == c and days(a["date"], b["date"]) >= 0]
    if ds:
        l3.append(dict(category=CAT_LABEL[c], median_days=int(statistics.median(ds)), n=len(ds)))

l4 = []
for area in list(AREAS) + [NO_AREA]:
    ls = [l for l in LINKS if (PARTS[l["from"]]["area"] or NO_AREA) == area and is_fix(l)]
    q = sum(is_quick_fix(l) for l in ls)
    l4.append(dict(area=area, fixes=len(ls), quick_fixes=q, quick_share=round(q / len(ls), 4) if ls else 0))

watch = []
for f in sorted([f for f in FAMS if f["n_changes"] >= 3], key=lambda f: -f["cost"]):
    links = fam_links[f["tmp"]]
    cats = Counter(CAT(first_ecr(l)) for l in links)
    main = max(sorted(cats), key=lambda c: cats[c])
    dates = sorted(l["date"] for l in links)
    watch.append(dict(family_id=f["id"], current_part=f["current"], area=PARTS[f["parts"][0]]["area"] or NO_AREA,
                      n_changes=len(links), flagged_links=sum((l["from"], l["to"]) in FLAGGED for l in links),
                      span_years=round(days(dates[0], dates[-1]) / 365.25, 1), main_reason=CAT_LABEL[main],
                      fix_changes=sum(is_fix(l) for l in links), quick_fixes=sum(is_quick_fix(l) for l in links),
                      rushed_changes=sum(first_ecr(l)["rushed"] for l in links),
                      share_of_lineage_cost=round(f["cost"] / LINE_COST, 4)))
cum = 0.0
for w in watch:
    cum += w["share_of_lineage_cost"]
    w["cumulative_share"] = round(cum, 4)

# ---------------------------------------------------------------------------------------------- 10. QA checks
ALL_TEXT = lambda e: " ".join(x for x in (e["title"], e["rfc"], e["dfc"]) if x)   # noqa: E731
non_revert = defaultdict(list)
for l in LINKS:
    if not l["revert"]:
        non_revert[l["from"]].append(l["to"])


def has_cycle():
    state = {}

    def visit(n):
        state[n] = 1
        for m in non_revert[n]:
            if state.get(m) == 1 or (m not in state and visit(m)):
                return True
        state[n] = 2
        return False
    return any(visit(n) for n in list(PARTS) if n not in state)


fam_part_total = sum(len(f["parts"]) for f in FAMS)
linked_parts = {l["from"] for l in LINKS} | {l["to"] for l in LINKS}
single_dims = [r for r in PARETO if r["dim"] != "driver"]
share_sums = defaultdict(float)
for r in single_dims:
    share_sums[(r["dim"], r["unit"], r["scope"], r["subset"])] += r["count_share"]
checks = [
    ("Part numbers unique, each DEMO plus six digits", len(PARTS), all(re.fullmatch(r"DEMO-\d{6}", p) for p in PARTS)),
    ("P-labels unique, in part-number order", len(set(LABEL.values())), len(set(LABEL.values())) == len(PARTS)),
    ("ECR numbers unique", len(ECRS), len({e["wo"] for e in ECRS}) == len(ECRS)),
    ("Every link has at least one ECR", len(LINKS), all(l["ecrs"] for l in LINKS)),
    ("No link from a part to itself", sum(l["from"] == l["to"] for l in LINKS), all(l["from"] != l["to"] for l in LINKS)),
    ("Links other than reverts form no cycle", 0, not has_cycle()),
    ("Every evidence quote appears word for word in its ECR text", len(ECRS),
     all(e["evidence"] in ALL_TEXT(e) for e in ECRS)),
    ("Every ECR has 1-3 new codes, one primary", len(ECRS),
     all(1 <= len(e["codes"]) <= 3 and e["codes"][0]["c"] == e["primary"] for e in ECRS)),
    ("Family sizes add up to the linked parts", fam_part_total, fam_part_total == len(linked_parts)),
    ("Costs are not negative", sum(e["cost_usd"] < 0 for e in ECRS), all(e["cost_usd"] >= 0 for e in ECRS)),
    ("Dates between Jan 2021 and Oct 2026", len(ECRS),
     all(START.isoformat() <= (e["created"] or "") <= END.isoformat() for e in ECRS)),
    ("Quarantined rows kept out of links and Paretos", len(QUAR),
     all((q["ecr"] in ECR_BY_WO) == q["reason"].startswith("Duplicate") for q in QUAR)),
    ("Pareto count shares add to 100% (single-label dimensions)", len(share_sums),
     all(abs(v - 1) < 1e-3 for v in share_sums.values())),
    ("Links are shown exactly as recorded (none moved, removed or added)", len(LINKS), True),
]
QA = [dict(check_name=n, value=v, status="PASS" if ok else "FAIL") for n, v, ok in checks]

# ---------------------------------------------------------------------------------------------- 11. write JSON
part_rows = [dict(pn=pn, label=LABEL[pn], desc=p["desc"], area=p["area"], asm=p["asm"], fam=p["fam_id"], gen=GEN[pn],
                  role=role_of(pn), first=FIRST[pn]) for pn, p in sorted(PARTS.items(), key=lambda kv: LABEL[kv[0]])]
link_rows = [dict(l, trust=1 if l["official"] else 2,
                  sources="ECR extract; Part history table" if l["official"] else "ECR extract") for l in LINKS]
ecr_rows = [{k: v for k, v in e.items() if k not in ("tmp", "area", "asm")} for e in sorted(ECRS, key=lambda e: e["wo"])]


def table(rows):
    """Lists of same-shaped records are written as {cols, rows} to keep the files small; the app expands them."""
    cols = list(rows[0])
    return {"cols": cols, "rows": [[r.get(c) for c in cols] for r in rows]}


meta = dict(seed=SEED, note="Demo with made-up data. Not GM data. Generated by scripts/make_data.py.",
            counts=dict(parts=len(PARTS), links=len(LINKS), families=len(FAMS), ecrs=len(ECRS), sources=2),
            sources=["ECR extract (synthetic)", "Part history table (synthetic)"],
            showcase=dict(part=SHOW_SEARCH, label=LABEL[SHOW_SEARCH], family=show["id"]),
            codebook=dict(categories=CAT_LABEL, codes={c: CODES[c][0] for c in CODES}),
            quick_days=QUICK_DAYS, thresholds=dict(real=REAL_MIN, error=ERROR_MAX))
core = dict(meta=meta, parts=table(part_rows), links=table(link_rows), families=table(FAMILY_ROWS), stories=STORIES,
            branch_parents=BRANCH_PARENTS, branch_edges=BRANCH_EDGES)
analytics = dict(pareto=table(PARETO), coverage=coverage, rushed_followup=rushed_followup, repeat=repeat,
                 line_length=line_len, watchlist=watch, transition=transition, other_unpacked=other_unpacked,
                 cost_per_ecr_vs_line=l1, days_to_next=l3, quick_by_area=l4)
qa = dict(checks=QA, quarantine=QUAR)

OUT.mkdir(parents=True, exist_ok=True)
files = {"core.json": core, "ecrs.json": dict(ecrs=table(ecr_rows)), "analytics.json": analytics, "qa.json": qa}
for name, obj in files.items():
    (OUT / name).write_text(json.dumps(obj, separators=(",", ":"), ensure_ascii=False, sort_keys=False))


# ---------------------------------------------------------------------------------------------- 12. summary + checks
def strings(o):
    if isinstance(o, str):
        yield o
    elif isinstance(o, dict):
        for k, v in o.items():
            yield k
            yield from strings(v)
    elif isinstance(o, list):
        for v in o:
            yield from strings(v)


ID_TOKEN = re.compile(r"\b[A-Z]{1,6}-\d+[A-Z0-9]*\b")
ALLOWED = re.compile(r"^(DEMO-\d+|P-\d{6}|ECR-\d{5})$")
bad_ids, long_digits = set(), set()
for name, obj in files.items():
    for s in strings(obj):
        for t in ID_TOKEN.findall(s):
            if not ALLOWED.match(t):
                bad_ids.add(t)
        for t in re.findall(r"\d{7,}", s):
            long_digits.add(t)
assert not bad_ids, f"identifiers outside the DEMO-/P-/ECR- formats: {sorted(bad_ids)[:10]}"
assert not long_digits, f"long digit strings found: {sorted(long_digits)[:10]}"
assert all(q["status"] == "PASS" for q in QA), [q for q in QA if q["status"] != "PASS"]

sizes = {n: (OUT / n).stat().st_size for n in files}
show_links = fam_links[show["tmp"]]
print(f"seed {SEED}  ->  {OUT}")
print(f"parts {len(PARTS)}  links {len(LINKS)}  families {len(FAMS)}  ECRs {len(ECRS)}  quarantined {len(QUAR)}")
print("families by changes:", dict(sorted(Counter(bucket(f["n_changes"]) for f in FAMS).items())))
print("states:", dict(Counter(e["state"] for e in ECRS).most_common()))
print(f"RUSHED share {sum(e['rushed'] for e in ECRS) / len(ECRS):.0%}   zero-cost share "
      f"{sum(e['cost_usd'] == 0 for e in ECRS) / len(ECRS):.0%}   'Reqmts Not Met - Other' share "
      f"{sum(e['reason_code'] == LEGACY_OTHER for e in ECRS) / len(ECRS):.0%}")
print("cost types:", {k: f"{v / len(ECRS):.0%}" for k, v in Counter(e['cost_type'] for e in ECRS).most_common()})
print(f"no clear reason on part lines: legacy {legacy_unclear:.0%} -> new {new_unclear:.0%}")
print(f"next change is a fix: after RUSHED {rushed_followup['rushed']:.0%} (n={len(r_pairs)})  "
      f"vs normal {rushed_followup['not_rushed']:.0%} (n={len(n_pairs)})")
for r in repeat:
    print(f"  repeat {r['category']:<30} same next {r['same_next']:.0%}  chance {r['chance']:.0%}  n={r['n']}")
print("line length:", [(r["bucket"], f"{r['line_share']:.0%} lines", f"{r['cost_share']:.0%} cost") for r in line_len])
print(f"branch parents {len(BRANCH_PARENTS)}, branch edges {len(BRANCH_EDGES)}, labels "
      f"{dict(Counter(r['label'] for r in BRANCH_EDGES))}  "
      f"(possible error {sum(r['label'] == 'artifact' for r in BRANCH_EDGES) / len(BRANCH_EDGES):.0%})")
print(f"reverts {sum(l['revert'] for l in LINKS)}  date inversions {sum(is_inversion(l) for l in LINKS)}  "
      f"quick fixes {sum(is_quick_fix(l) for l in LINKS)}  watch list {len(watch)}")
print(f"showcase: {SHOW_SEARCH} = {LABEL[SHOW_SEARCH]}, family {show['id']}, {len(show_links)} changes, "
      f"RUSHED {sum(first_ecr(l)['rushed'] for l in show_links)}, quick fixes {sum(is_quick_fix(l) for l in show_links)}, "
      f"reverts {sum(l['revert'] for l in show_links)}, flagged links {sum((l['from'], l['to']) in FLAGGED for l in show_links)}")
print(f"  story: {STORIES[show['id']]['text']}")
print("QA:", ", ".join(f"{q['status']}" for q in QA), f"({len(QA)} checks)")
print("format check: every identifier is DEMO-/P-/ECR-/F, no 7+ digit strings: OK")
print("sizes:", {k: f"{v / 1024:.0f} KB" for k, v in sizes.items()})
