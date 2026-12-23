/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { createRoot } from "react-dom/client";
import "./lib/jobs";
import App from "./App";
import { useStore } from "./store";
import { safeGetLocal, safeSetLocal } from "./lib/localStore";

// Pro opens the project in the URL, else the last one used
const pid = new URLSearchParams(location.search).get("project") || safeGetLocal("abe_project") || "default";
safeSetLocal("abe_project", pid);
useStore.setState({ projectId: pid });
import "./styles.css";

createRoot(document.getElementById("root")!).render(<App />);
