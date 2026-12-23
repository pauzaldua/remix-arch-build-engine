/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { createRoot } from "react-dom/client";
import "../lib/jobs";
import "./boot";
import LabApp from "./LabApp";
import "../styles.css";
import "./lab.css";

createRoot(document.getElementById("root")!).render(<LabApp />);
