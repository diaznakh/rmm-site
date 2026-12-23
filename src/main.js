import "@fontsource/rozha-one/latin-400.css";
import "@fontsource/rozha-one/latin-ext-400.css";
import "@fontsource-variable/anek-latin/wdth.css";
import "@fontsource/courier-prime/latin-400.css";
import "@fontsource/courier-prime/latin-700.css";

import "./css/base.css";
import "./css/stage.css";
import "./css/bands.css";

import { initMode } from "./js/mode.js";
import { initStage } from "./js/stage.js";
import { initKeytag } from "./js/keytag.js";
import { initPrinter } from "./js/printer.js";
import { initTilt } from "./js/tilt.js";
import { initGuest } from "./js/guest.js";
import { initKitchen } from "./js/kitchen.js";
import { initFloor } from "./js/floor.js";
import { initOwner } from "./js/owner.js";
import { initLoyalty } from "./js/loyalty.js";
import { initDemoForm } from "./js/demo-form.js";

const header = document.querySelector("[data-header]");
const onScroll = () => header?.classList.toggle("is-scrolled", window.scrollY > 8);
window.addEventListener("scroll", onScroll, { passive: true });
onScroll();

initMode();
initStage();
initKeytag();
initPrinter();
initTilt();
initGuest();
initKitchen();
initFloor();
initOwner();
initLoyalty();
initDemoForm();
