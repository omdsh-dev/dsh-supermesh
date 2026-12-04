window.__ModuleLoader__.load({id:"dsh-supermesh",factory:(require)=>{var module={exports:{}};var exports=module.exports;
Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
let react_compiler_runtime = require("react-compiler-runtime");
let _tanstack_react_query = require("@tanstack/react-query");
let react_jsx_runtime = require("react/jsx-runtime");
let react = require("react");
require("react-dom");
let _deepseek_ai_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");
let recharts = require("recharts");
let _deepseek_ai_dsh_client_store = require("@deepseek-ai/dsh-client-store");
// src/client/apis/index.ts
/** @method get */
async function getApiSupermeshProject(config) {
	const response = await fetch("/api/supermesh/project", { ...config });
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method post */
async function postApiSupermeshProject(config) {
	const response = await fetch("/api/supermesh/project", {
		method: "POST",
		...config
	});
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method patch */
async function patchApiSupermeshProjectId(paths, body, config) {
	const response = await fetch(`/api/supermesh/project/${paths.id}`, {
		headers: { "Content-Type": "application/json" },
		method: "PATCH",
		body: JSON.stringify(body),
		...config
	});
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method post */
async function postApiSupermeshRepository(body, config) {
	const response = await fetch("/api/supermesh/repository", {
		headers: { "Content-Type": "application/json" },
		method: "POST",
		body: JSON.stringify(body),
		...config
	});
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method get */
async function getApiSupermeshTicket(query, config) {
	const querystr = new URLSearchParams(Object.entries(query || {}));
	const response = await fetch(`/api/supermesh/ticket?${querystr}`, { ...config });
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method get */
async function getApiSupermeshTicketCount(query, config) {
	const querystr = new URLSearchParams(Object.entries(query || {}));
	const response = await fetch(`/api/supermesh/ticket/count?${querystr}`, { ...config });
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method get */
async function getApiSupermeshTicketId(paths, config) {
	const response = await fetch(`/api/supermesh/ticket/${paths.id}`, { ...config });
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method patch */
async function patchApiSupermeshTicketId(paths, body, config) {
	const response = await fetch(`/api/supermesh/ticket/${paths.id}`, {
		headers: { "Content-Type": "application/json" },
		method: "PATCH",
		body: JSON.stringify(body),
		...config
	});
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method post */
async function postApiSupermeshAskIdAnswer(paths, body, config) {
	const response = await fetch(`/api/supermesh/ask/${paths.id}/answer`, {
		headers: { "Content-Type": "application/json" },
		method: "POST",
		body: JSON.stringify(body),
		...config
	});
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method get */
async function getApiSupermeshNode(config) {
	const response = await fetch("/api/supermesh/node", { ...config });
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method get */
async function getApiSupermeshEdge(config) {
	const response = await fetch("/api/supermesh/edge", { ...config });
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method get */
async function getApiSupermeshGroup(config) {
	const response = await fetch("/api/supermesh/group", { ...config });
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method get */
async function getApiSupermeshStatus(config) {
	const response = await fetch("/api/supermesh/status", { ...config });
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method get */
async function getApiSupermeshPending(config) {
	const response = await fetch("/api/supermesh/pending", { ...config });
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method get */
async function getApiSupermeshDelivery(config) {
	const response = await fetch("/api/supermesh/delivery", { ...config });
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method get */
async function getApiSupermeshThread(config) {
	const response = await fetch("/api/supermesh/thread", { ...config });
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method get */
async function getApiSupermeshTrigger(config) {
	const response = await fetch("/api/supermesh/trigger", { ...config });
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method get */
async function getApiSupermeshTopic(query, config) {
	const querystr = new URLSearchParams(Object.entries(query || {}));
	const response = await fetch(`/api/supermesh/topic?${querystr}`, { ...config });
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method get */
async function getApiSupermeshTopicCount(query, config) {
	const querystr = new URLSearchParams(Object.entries(query || {}));
	const response = await fetch(`/api/supermesh/topic/count?${querystr}`, { ...config });
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method get */
async function getApiSupermeshSubscription(config) {
	const response = await fetch("/api/supermesh/subscription", { ...config });
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method get */
async function getApiSupermeshChannel(config) {
	const response = await fetch("/api/supermesh/channel", { ...config });
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method put */
async function putApiSupermeshChannelIdConfiguration(paths, body, config) {
	const response = await fetch(`/api/supermesh/channel/${paths.id}/configuration`, {
		headers: { "Content-Type": "application/json" },
		method: "PUT",
		body: JSON.stringify(body),
		...config
	});
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method delete */
async function deleteApiSupermeshChannelIdCredential(paths, config) {
	const response = await fetch(`/api/supermesh/channel/${paths.id}/credential`, {
		method: "DELETE",
		...config
	});
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method post */
async function postApiSupermeshChannelIdAuthentication(paths, body, config) {
	const response = await fetch(`/api/supermesh/channel/${paths.id}/authentication`, {
		headers: { "Content-Type": "application/json" },
		method: "POST",
		body: JSON.stringify(body),
		...config
	});
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method get */
async function getApiSupermeshChannelIdAuthenticationAuthenticationId(paths, config) {
	const response = await fetch(`/api/supermesh/channel/${paths.id}/authentication/${paths.authenticationId}`, { ...config });
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method get */
async function getApiSupermeshSetting(config) {
	const response = await fetch("/api/supermesh/setting", { ...config });
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method patch */
async function patchApiSupermeshSetting(body, config) {
	const response = await fetch("/api/supermesh/setting", {
		headers: { "Content-Type": "application/json" },
		method: "PATCH",
		body: JSON.stringify(body),
		...config
	});
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method get */
async function getApiSupermeshAgentModel(config) {
	const response = await fetch("/api/supermesh/agent/model", { ...config });
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method patch */
async function patchApiSupermeshAgentModel(body, config) {
	const response = await fetch("/api/supermesh/agent/model", {
		headers: { "Content-Type": "application/json" },
		method: "PATCH",
		body: JSON.stringify(body),
		...config
	});
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method get */
async function getApiSupermeshAgentModelCatalog(config) {
	const response = await fetch("/api/supermesh/agent/model/catalog", { ...config });
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method get */
async function getApiSupermeshAgentPreset(config) {
	const response = await fetch("/api/supermesh/agent/preset", { ...config });
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method patch */
async function patchApiSupermeshAgentPreset(body, config) {
	const response = await fetch("/api/supermesh/agent/preset", {
		headers: { "Content-Type": "application/json" },
		method: "PATCH",
		body: JSON.stringify(body),
		...config
	});
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method put */
async function putApiSupermeshSessionMain(config) {
	const response = await fetch("/api/supermesh/session/main", {
		method: "PUT",
		...config
	});
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method get */
async function getApiSupermeshSessionRole(config) {
	const response = await fetch("/api/supermesh/session/role", { ...config });
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method get */
async function getApiSupermeshSessionIdMailbox(paths, config) {
	const response = await fetch(`/api/supermesh/session/${paths.id}/mailbox`, { ...config });
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
// src/client/client.ts
const client = new _tanstack_react_query.QueryClient({ defaultOptions: { queries: {
	staleTime: 3e4,
	retry: false,
	refetchOnWindowFocus: false
} } });
// src/client/components/icons.tsx
function GitHubIcon(props) {
	const $ = (0, react_compiler_runtime.c)(3);
	let t0;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" });
		$[0] = t0;
	} else t0 = $[0];
	let t1;
	if ($[1] !== props) {
		t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
			width: 24,
			height: 24,
			viewBox: "0 0 24 24",
			xmlns: "http://www.w3.org/2000/svg",
			fill: "currentColor",
			"aria-hidden": "true",
			...props,
			children: t0
		});
		$[1] = props;
		$[2] = t1;
	} else t1 = $[2];
	return t1;
}
function FeishuIcon(props) {
	const $ = (0, react_compiler_runtime.c)(5);
	let t0;
	let t1;
	let t2;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
			d: "M944.32 341.41c-3.052 0.225-3.791-1.157-4.08-4.081a22.947 22.947 0 0 0-1.704-9.16c-2.925-4.628-2.057-9.995-4.564-14.72a26.29 26.29 0 0 1-2.86-8.13c-0.16-1.64 0.225-3.985-0.932-4.917-2.635-1.929-1.639-4.982-3.214-7.489a64.501 64.501 0 0 1-3.214-9.802 41.49 41.49 0 0 1-3.503-10.862c0-1.8-2.153-1.864-2.089-3.729 0.161-3.053-2.057-5.56-2.796-8.484a101.075 101.075 0 0 0-4.66-11.506 88.862 88.862 0 0 0-3.728-8.998c-2.057-4.146-3.792-8.42-6.202-12.502-2.347-3.503-2.99-8.195-5.432-12.148a68.326 68.326 0 0 1-5.27-10.22c-2.443-5.657-5.914-10.574-8.646-16.07s-5.463-10.637-8.516-15.78-5.432-10.059-8.774-14.783c-1.35-1.928-3.503-3.792-3.857-6.01a16.07 16.07 0 0 0-4.37-7.23c-2.057-2.443-2.154-6.91-6.203-7.843 0 0-0.16-0.417 0-0.578 0.29-3.214-4.339-4.21-3.921-7.585-3.503-1.285-2.571-6.427-6.588-7.552 0 0-0.161-0.354 0-0.482 0.289-3.375-2.925-5.207-4.339-7.36a56.146 56.146 0 0 0-6.203-7.842c-1.06-1.157-2.924-2.153-3.214-3.567-1.414-5.014-6.138-7.552-8.516-11.859a56.82 56.82 0 0 0-9.16-9.93A31.72 31.72 0 0 0 797 71.833c-3.857-1.51-6.91-4.66-11.57-4.917a142.18 142.18 0 0 0-14.365-2.924c0-1.125-0.29-1.929-1.64-1.929H268.357c-1.286 0-1.64 0.804-1.64 1.929-3.213-0.225-5.077 2.506-6.202 4.499a11.988 11.988 0 0 0 5.85 14.366 13.37 13.37 0 0 1 4.499 3.503c0.77 0.771 1.414 1.928 2.442 1.767a3.535 3.535 0 0 1 3.503 2.443 5.913 5.913 0 0 0 3.214 2.732 39.53 39.53 0 0 1 9.641 6.91 156.995 156.995 0 0 0 13.723 10.637 108.98 108.98 0 0 0 11.217 8.935c3.214 1.639 4.981 5.367 8.002 6.91 4.339 2.153 6.717 6.427 10.863 8.516a22.272 22.272 0 0 1 6.428 5.624c1.703 1.928 4.66 2.057 5.945 3.921 3.921 5.85 10.51 8.517 15.009 13.787s10.766 8.196 15.362 13.434c5.495 6.428 12.855 11.056 18.865 17.001 4.081 4.21 8.356 8.131 12.566 12.084 3.214 3.214 6.588 6.203 9.641 9.417 2.347 2.346 5.271 4.146 7.489 6.267a76.425 76.425 0 0 1 15.265 16.647l0.804 0.997c4.146 3.92 8.291 7.841 12.277 11.859 4.917 4.981 9.641 10.284 15.072 15.073a20.44 20.44 0 0 1 5.496 6.138 17.58 17.58 0 0 0 4.628 5.785 69.226 69.226 0 0 1 12.855 14.301c1.286 2.346 4.018 3.214 5.432 5.367 1.767 2.86 4.563 4.853 6.427 7.842 2.636 4.435 7.2 7.553 10.22 12.084a85.166 85.166 0 0 0 10.767 12.695c4.274 4.338 7.23 9.641 11.794 13.562 2.346 1.993 2.636 5.85 5.657 7.07a4.756 4.756 0 0 1 2.507 3.214c1.639 3.568 4.66 6.075 6.588 9.417s5.142 5.431 7.231 8.645a135.302 135.302 0 0 0 13.434 17.515c1.639 1.8 1.446 4.66 3.728 5.56 3.503 1.414 4.081 5.142 5.849 7.65a75.043 75.043 0 0 1 7.231 9.64c1.768 3.857 4.982 6.653 6.942 10.156s4.082 6.01 6.01 9.16a33.874 33.874 0 0 0 4.788 7.23c2.218 2.218 2.925 5.657 5.432 7.714s2.796 5.014 4.981 7.2 3.214 6.202 5.624 8.58a33.617 33.617 0 0 1 4.66 7.295c1.125 1.704 3.214 2.7 3.568 4.918s2.153 4.017 3.374 5.849a56.788 56.788 0 0 1 5.496 8.356 141.89 141.89 0 0 0 7.777 13.337c2.796 4.981 6.267 9.93 9.063 15.201 2.154 3.696 4.34 7.489 6.589 10.927 0.996 1.768 0.803 4.082 2.732 5.432s2.796 4.5 4.081 6.845a21.308 21.308 0 0 0 3.696 6.01 5.335 5.335 0 0 1 1.575 3.503c1.992 0.868 2.924-0.707 4.081-1.767l9.288-9.288 19.058-18.994c5.496-5.367 10.51-11.088 16.07-16.358 9.93-9.16 18.993-19.058 28.924-28.282a245.504 245.504 0 0 1 19.283-18.126 196.622 196.622 0 0 0 17.065-16.423l12.438-12.502c4.338-4.338 9.93-7.199 13.916-11.859a3.503 3.503 0 0 1 1.22-1.06 53.8 53.8 0 0 0 10.51-7.649c4.017-2.925 8.067-5.85 12.052-8.934a60.71 60.71 0 0 0 6.267-4.082 80.731 80.731 0 0 1 17.355-10.702q9.191-5.624 18.865-10.349a61.673 61.673 0 0 1 13.498-6.652 150.086 150.086 0 0 0 15.298-6.781 14.173 14.173 0 0 0 5.206-1.8 47.372 47.372 0 0 1 10.927-4.146 16.07 16.07 0 0 1 5.367-2.153 112.709 112.709 0 0 0 12.213-3.696c1.157-0.225 2.056-0.932 1.06-2.346",
			fill: "#00D6B9"
		});
		t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
			d: "M1058.701 629.98c-1.221-0.868-1.96 0.225-2.7 0.996a61.641 61.641 0 0 0-5.785 7.006l-9.641 11.088q-9.899 10.862-20.793 20.729c-5.56 5.078-11.795 9.416-17.74 14.012-2.315 1.64-4.5 3.503-6.814 4.982a45.99 45.99 0 0 1-7.52 5.27 140.637 140.637 0 0 0-14.72 8.356 216.805 216.805 0 0 1-26.225 12.277c-5.077 2.057-10.059 4.339-15.297 5.946-4.146 1.35-8.26 3.213-12.47 4.21a33.295 33.295 0 0 0-4.21 0.643 107.792 107.792 0 0 1-12.855 3.567 77.71 77.71 0 0 0-11.088 1.703c-4.982 2.346-10.638 0.16-15.234 3.214-7.263 0-14.43 0.771-21.725 1.35a366.376 366.376 0 0 1-38.566-1.157 100.11 100.11 0 0 0-17.226-2.282 1.253 1.253 0 0 1-0.868-0.29 9.641 9.641 0 0 0-6.428-1.445 68.904 68.904 0 0 1-13.048-1.8 90.212 90.212 0 0 1-12.47-3.857c-2.378-0.803-4.98-0.289-7.102-1.414a37.023 37.023 0 0 0-9.995-3.214c-7.97-1.703-15.362-5.013-23.46-6.427-5.304-0.868-9.932-3.921-15.299-4.982-3.696-0.803-7.391-2.153-10.959-3.214-4.563-1.51-9.127-3.213-13.755-4.274-7.392-1.993-14.205-5.206-21.5-7.488-8.678-2.86-17.034-6.428-25.711-9.16a90.373 90.373 0 0 0-15.137-5.624 18.93 18.93 0 0 1-6.653-2.507c-4.05-2.346-8.677-3.213-12.855-5.142-3.471-1.703-7.392-2.507-10.799-4.21a94.744 94.744 0 0 1-17.322-7.874 2.185 2.185 0 0 0-1.286-0.353 32.685 32.685 0 0 1-11.505-4.146c-7.842-3.857-16.359-6.428-24.072-10.702-6.106-3.439-12.855-5.303-19.058-8.645a16.07 16.07 0 0 1-4.21-0.868 43.322 43.322 0 0 0-7.617-3.985c-5.077-1.414-8.902-5.078-13.851-6.589-2.893-0.803-5.014-3.213-7.681-3.985a36.284 36.284 0 0 1-8.71-4.017c-4.403-2.507-9.127-4.146-13.562-6.91a71.476 71.476 0 0 1-7.617-3.792c-3.214-2.635-8.099-2.443-10.22-6.428-5.303-0.482-8.902-4.563-13.466-6.427a168.565 168.565 0 0 1-15.49-8.645c-2.122-1.222-4.146-3.504-6.235-3.921a52.257 52.257 0 0 1-14.109-7.65 161.56 161.56 0 0 1-15.812-9.64c-0.803-0.483-2.089-0.419-2.667-1.061a48.207 48.207 0 0 0-12.117-8.196q-6.042-3.6-12.02-7.36c-4.916-3.213-9.994-6.138-14.654-9.64a82.113 82.113 0 0 1-9.642-6.14c-1.96-1.799-4.403-2.506-6.427-4.145-3.696-3.053-7.906-5.431-11.892-8.195a39.434 39.434 0 0 1-5.495-3.793 78.996 78.996 0 0 0-8.196-6.138c-3.856-3.214-8.677-5.496-12.47-8.934-2.313-1.993-5.591-2.346-7.262-5.143a4.66 4.66 0 0 0-3.214-2.281 22.497 22.497 0 0 1-6.428-4.146c-3.214-2.09-5.785-4.917-8.966-7.07-3.825-2.636-7.167-6.01-11.024-8.357s-7.263-6.588-11.505-8.998c-2.54-1.575-4.146-4.5-6.653-5.657a116.855 116.855 0 0 1-11.216-8.356c-3.214-1.992-5.303-5.784-8.678-7.552a88.059 88.059 0 0 1-9.641-8.195c-1.028-0.707-2.185-0.804-3.214-1.993a91.24 91.24 0 0 0-7.906-7.135 77.903 77.903 0 0 1-8.677-7.199 22.497 22.497 0 0 0-6.653-6.074c-3.824-1.446-5.496-4.853-8.484-7.006-3.696-2.7-6.428-6.427-10.124-9.416a37.955 37.955 0 0 1-6.813-5.657 96.415 96.415 0 0 0-9.417-9.48c-4.146-4.082-8.099-8.292-12.47-12.277-3.213-2.925-6.427-6.428-9.834-9.352s-5.945-5.946-9.127-8.774c-4.146-3.857-7.97-8.195-11.955-12.277s-8.131-8.002-11.956-12.277c-3.214-3.728-6.652-8.356-13.177-6.942a8.035 8.035 0 0 0-5.784 5.271c-3.214 0.353-1.897 2.86-1.897 4.274v472.24c0 1.864 0.161 3.728 0 5.56s0.515 2.089 1.864 2.153c-0.867 4.371 2.09 7.842 2.7 11.86a38.052 38.052 0 0 0 3.214 7.937 84.845 84.845 0 0 0 6.813 10.22 28.25 28.25 0 0 0 7.263 7.585c2.99 2.153 6.075 4.5 9.353 6.428A130.289 130.289 0 0 1 104.805 858a13.82 13.82 0 0 1 3.471 1.928 53.221 53.221 0 0 0 11.666 7.295c2.7 1.446 5.303 3.214 8.324 4.628 6.653 2.732 12.309 7.713 19.058 10.413 3.857 1.414 6.75 4.146 10.67 5.303a16.487 16.487 0 0 1 2.7 0.932 135.238 135.238 0 0 0 17.611 8.999c1.286 0.707 2.893 0.707 3.857 1.51a24.94 24.94 0 0 0 10.798 4.853 4.95 4.95 0 0 1 2.09 0.803 57.142 57.142 0 0 0 5.591 3.214c2.186 1.221 5.014 0.482 6.974 2.635a8.131 8.131 0 0 0 3.921 2.154 94.454 94.454 0 0 1 16.648 6.01c1.671 0.707 3.824 0 4.981 1.285 2.121 2.218 5.207 2.153 7.746 3.214a72.44 72.44 0 0 0 11.537 3.792c1.736 0.418 4.146 0 5.207 1.286a13.498 13.498 0 0 0 7.52 3.214c6.01 1.414 11.795 3.213 17.612 5.27 4.628 1.768 9.866 2.057 14.783 3.503a122.865 122.865 0 0 0 12.47 3.214c1.896 0.354 4.724-0.418 5.785 0.579 3.214 3.214 7.52 1.35 11.088 3.214a26.128 26.128 0 0 0 12.855 1.992c0.803 0 2.089-0.225 2.475 0.16 3.213 3.215 8.484 0 11.602 3.44a110.33 110.33 0 0 1 22.303 3.213c4.725 1.415 9.995 0.643 14.945 1.8a144.333 144.333 0 0 0 18.93 1.703c4.145 0.354 8.259 0.161 12.308 0.225 0 1.35 0.74 1.864 2.09 1.768h89.761c1.318 0 2.09-0.418 2.09-1.768 9.994 0.515 19.764-1.8 29.695-1.446h5.496c1.317 0 2.089-0.482 1.96-1.864a101.043 101.043 0 0 0 13.273-1.639 206.681 206.681 0 0 0 21.308-3.214c3.47-1.157 7.52-1.06 11.216-1.928a47.725 47.725 0 0 1 13.627-1.864c0.514 0 1.317 0 1.575-0.225 2.314-3.214 6.234-1.639 9.288-3.214a23.975 23.975 0 0 1 10.862-1.928 3.889 3.889 0 0 0 1.607-0.225 26.514 26.514 0 0 1 10.67-3.375 70.704 70.704 0 0 0 14.655-3.856 64.084 64.084 0 0 1 10.927-2.925c0.804-0.16 1.736-0.16 2.121-0.642a14.72 14.72 0 0 1 7.52-2.925c4.79-1.286 9.353-3.214 14.11-4.5 1.606-0.417 3.47 0 4.724-0.867a29.214 29.214 0 0 1 12.309-4.982 3.824 3.824 0 0 0 2.089-0.707 17.226 17.226 0 0 1 6.941-3.213 32.138 32.138 0 0 0 10.799-4.018c2.828-1.414 5.946-2.507 8.902-3.985a24.779 24.779 0 0 1 7.392-3.214c3.857-0.707 6.428-4.081 10.445-4.917a29.439 29.439 0 0 0 8.484-3.631c4.21-2.41 8.678-4.371 12.856-6.428a56.274 56.274 0 0 0 8.13-4.275 65.434 65.434 0 0 1 10.8-6.01c4.852-2.153 9.062-5.27 13.85-7.295 4.21-1.928 7.907-5.013 12.117-7.36 2.025-1.156 3.92-2.988 5.946-3.985a68.422 68.422 0 0 0 6.652-3.92 56.338 56.338 0 0 0 8.549-5.496c2.185-2.218 5.078-2.925 7.327-4.982a98.247 98.247 0 0 0 8.678-5.849c0.868-0.803 1.382-1.639 2.539-1.639a4.05 4.05 0 0 0 3.214-2.089 7.135 7.135 0 0 1 3.213-2.796c3.857-1.446 5.946-5.206 9.642-7.006a47.05 47.05 0 0 0 6.235-4.66c3.567-2.507 6.942-5.206 10.38-7.842 1.896-1.51 3.536-4.081 5.432-4.66 4.146-1.35 5.431-5.849 9.352-7.552a12.855 12.855 0 0 0 3.567-2.636c2.957-3.213 6.653-6.01 9.931-9.288 2.089-2.153 4.917-3.213 6.942-5.495a55.6 55.6 0 0 1 7.81-7.874 68.84 68.84 0 0 0 6.941-6.717l12.534-12.373c4.146-4.017 8.1-8.131 12.18-12.052a52.45 52.45 0 0 0 6.653-7.842 41.973 41.973 0 0 1 7.52-7.874c2.122-1.767 2.829-4.435 4.79-6.267a35.352 35.352 0 0 0 7.552-8.58c2.25-3.857 6.074-6.267 8.13-10.22 1.511-2.797 4.404-4.66 6.171-7.489a67.49 67.49 0 0 1 6.428-8.356 51.132 51.132 0 0 0 6.974-9.48c1.735-3.632 4.917-5.85 6.653-9.45a56.692 56.692 0 0 1 6.427-9.223 72.279 72.279 0 0 0 4.05-6.588c2.185-3.214 4.499-6.428 6.877-9.802a22.497 22.497 0 0 1 2.314-4.339 10.895 10.895 0 0 0 4.146-8.999",
			fill: "#3370FF"
		});
		t2 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
			d: "M1218.332 351.277a2.828 2.828 0 0 0-1.768-0.772 28.603 28.603 0 0 1-5.656-2.057 35.127 35.127 0 0 0-5.946-3.503 43.483 43.483 0 0 1-9.48-3.567c-3.696-2.86-8.228-2.732-12.149-4.853a30.146 30.146 0 0 0-8.87-3.214c-2.346-0.418-4.853-1.575-7.199-2.217-3.214-1.06-6.428-2.154-9.641-3.053q-7.617-1.864-15.073-4.371a26.321 26.321 0 0 0-10.767-1.8c-0.803-3.503-3.631-1.446-5.624-1.864a36.991 36.991 0 0 1-7.295-1.768c-7.778-1.35-15.716-1.639-23.558-3.438-6.202-1.35-12.855-0.579-19.282-1.51a96.415 96.415 0 0 0-11.635-0.29c0-1.51-0.77-1.864-2.089-1.864h-37.408c-1.415 0-2.154 0.418-2.154 1.864-9.641-0.514-18.865 1.639-28.442 1.575h-5.624a1.64 1.64 0 0 0-2.057 1.767c-5.432-0.482-10.51 1.929-16.07 1.575a1.703 1.703 0 0 0-0.931 0.29c-4.21 2.924-9.353 1.863-13.788 3.438-3.631 1.157-7.938 0.996-11.344 2.346-2.732 0.932-5.85 1.703-8.517 2.796a24.554 24.554 0 0 1-10.702 2.153c0 0.707 0.29 1.51-0.643 1.64a35.352 35.352 0 0 0-5.945 1.767c-5.657 1.414-10.927 3.567-16.359 5.496a147.45 147.45 0 0 1-13.916 5.367c-5.367 1.285-9.127 5.624-14.719 6.427a9.384 9.384 0 0 0-4.853 1.768 17.387 17.387 0 0 1-5.27 3.214 34.999 34.999 0 0 0-8.485 4.21c-3.92 2.571-8.195 4.339-11.923 6.91-1.447 1.06-3.857 0.578-4.564 1.767-2.7 4.789-8.356 4.853-12.148 7.874s-8.935 5.624-13.016 8.71c-3.44 2.57-7.006 4.981-10.22 7.713-4.275 3.696-8.87 7.006-13.434 10.348-2.346 1.768-3.792 4.918-6.267 5.657a26.096 26.096 0 0 0-8.517 7.006c-2.57 2.635-5.431 5.27-8.002 8.067-3.92 4.081-8.131 7.841-12.213 11.794a68.23 68.23 0 0 1-9.127 8.838 107.792 107.792 0 0 0-13.08 12.084 418.762 418.762 0 0 0-12.63 12.438c-4.79 4.917-10.06 9.352-14.623 14.366-3.857 4.499-8.42 8.356-12.566 12.501s-8.292 8.646-12.856 12.856-8.58 8.291-12.63 12.855q-4.885 5.142-10.06 10.06a53.896 53.896 0 0 1-10.509 9.48c-0.482 2.057-2.153 2.925-3.695 3.985a82.306 82.306 0 0 0-11.795 10.349 44.447 44.447 0 0 1-7.488 7.006 122.64 122.64 0 0 0-12.438 9.995 124.247 124.247 0 0 0-14.912 12.277c-2.218 2.089-5.624 2.442-7.07 5.27s-4.275 1.929-5.721 3.857c-2.925 4.017-7.842 5.656-11.41 8.934a48.625 48.625 0 0 1-7.648 5.143 20.44 20.44 0 0 0-4.789 2.731 55.342 55.342 0 0 1-10.991 7.778 20.311 20.311 0 0 0-5.27 3.214 73.597 73.597 0 0 1-8.485 6.01 34.195 34.195 0 0 1-9.063 5.56c-4.275 1.638-7.488 4.66-11.41 6.588-5.27 2.57-10.22 5.785-15.426 8.356-1.35 0.707-3.696 1.157-4.435 3.053 0 1.157 0.514 1.51 1.51 2.089a46.986 46.986 0 0 0 7.2 2.7c3.728 1.767 7.295 3.856 11.087 5.43a33.199 33.199 0 0 0 10.799 4.275 10.638 10.638 0 0 1 5.206 2.636 24.907 24.907 0 0 0 8.517 4.081 41.073 41.073 0 0 0 7.36 2.925 14.27 14.27 0 0 1 5.367 1.285 68.069 68.069 0 0 0 7.713 4.5c1.703 1.06 3.985-0.354 5.013 1.157 1.415 2.217 4.082 2.506 5.657 3.213 4.853 1.768 9.352 3.696 14.14 5.657a124.118 124.118 0 0 1 12.277 5.142c3.214 1.8 7.778 1.928 11.634 3.503 1.415 0.771 2.218 2.089 3.793 2.282a23.847 23.847 0 0 1 10.509 3.214c0.996 0.642 2.089 1.864 3.375 2.089a64.887 64.887 0 0 1 11.087 3.213 50.553 50.553 0 0 0 10.51 3.503c1.992 0.225 2.41 2.218 4.274 2.218a42.101 42.101 0 0 1 9.127 2.796c4.275 1.06 8.485 2.571 12.63 3.857 0.932 0.289 2.572-0.161 2.99 0.353 2.57 3.503 6.845 1.768 10.22 3.503a105.735 105.735 0 0 0 12.855 4.146 39.562 39.562 0 0 0 11.73 3.053 3.214 3.214 0 0 1 1.864 0.579 30.403 30.403 0 0 0 9.063 3.503c1.446 0.225 2.989 0.514 4.5 0.707 2.731 0.482 4.98 2.346 7.584 2.507 3.92 0.16 7.231 2.57 11.345 2.731 1.51 0 4.081-0.16 5.367 1.157 2.635 2.636 6.428 2.443 9.352 3.214 6.428 1.768 13.434 1.35 20.054 3.503a111.134 111.134 0 0 0 12.438 1.928 128.553 128.553 0 0 0 21.436 1.447 219.15 219.15 0 0 0 40.14-0.997 83.11 83.11 0 0 0 9.932-1.446 79.22 79.22 0 0 1 14.43-2.442 67.49 67.49 0 0 1 12.277-1.768 1.253 1.253 0 0 0 0.867-0.225 44.672 44.672 0 0 1 11.73-3.567 42.487 42.487 0 0 0 8.228-2.154 23.397 23.397 0 0 1 7.778-3.053c4.274-0.707 7.23-4.274 11.57-3.985 0.16 0 0.353-0.225 0.578-0.29a31.817 31.817 0 0 1 9.641-4.627 84.01 84.01 0 0 0 10.349-4.274c4.435-2.218 8.71-5.207 13.016-7.778 1.285-0.771 3.214 0.354 4.081-1.767a5.4 5.4 0 0 1 4.275-2.925 7.552 7.552 0 0 0 5.72-4.082c0.418-1.157 1.222-1.157 2.09-1.157a3.214 3.214 0 0 0 2.924-1.574 40.237 40.237 0 0 1 11.088-8.774c3.985-2.796 7.006-6.428 11.087-8.999a62.573 62.573 0 0 0 12.277-11.345c3.214-3.438 6.428-7.006 9.93-10.059 2.797-2.442 4.082-5.72 6.782-8.13 1.864-1.768 4.853-3.44 5.624-6.01 1.157-4.082 4.435-5.657 7.2-8.196a15.78 15.78 0 0 1 4.145-5.431l1.06-1.64c1.447-0.803 0.643-2.988 2.218-3.92a16.969 16.969 0 0 0 4.917-7.778 129.1 129.1 0 0 1 6.428-11.505 89.537 89.537 0 0 1 6.781-12.277 56.82 56.82 0 0 0 5.27-10.284c2.925-6.01 5.914-11.988 9.064-17.837q2.828-5.239 5.27-10.702c1.64-3.792 3.793-7.295 5.496-10.927s4.082-7.231 5.432-10.927c1.767-4.564 4.274-8.42 6.266-12.855 0.579-1.51 0.418-3.375 1.511-4.5a22.079 22.079 0 0 0 4.789-8.484c1.703-4.564 5.56-8.067 5.945-13.145l0.354-0.16a13.916 13.916 0 0 0 3.214-5.271 70.704 70.704 0 0 1 4.081-8.774 94.294 94.294 0 0 0 6.846-13.209c1.446-2.731 2.506-5.849 4.081-8.291 2.507-4.082 4.274-8.646 6.588-12.695a52.032 52.032 0 0 0 4.275-9.063 35.127 35.127 0 0 1 3.503-6.01 73.211 73.211 0 0 1 6.91-10.927c1.285-1.35 1.157-3.214 2.731-4.788a56.37 56.37 0 0 0 5.946-9.063 47.404 47.404 0 0 1 4.339-6.717 55.439 55.439 0 0 0 8.291-10.992 101.782 101.782 0 0 1 7.874-10.284c4.371-5.27 9.063-10.51 13.852-15.78l12.855-13.916c2.571-2.635 1.864-3.213 0-5.142",
			fill: "#133C9A"
		});
		$[0] = t0;
		$[1] = t1;
		$[2] = t2;
	} else {
		t0 = $[0];
		t1 = $[1];
		t2 = $[2];
	}
	let t3;
	if ($[3] !== props) {
		t3 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
			width: 24,
			height: 24,
			viewBox: "0 0 1317 1024",
			xmlns: "http://www.w3.org/2000/svg",
			fill: "currentColor",
			"aria-hidden": "true",
			...props,
			children: [
				t0,
				t1,
				t2
			]
		});
		$[3] = props;
		$[4] = t3;
	} else t3 = $[4];
	return t3;
}
function GitLabIcon(props) {
	const $ = (0, react_compiler_runtime.c)(3);
	let t0;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("g", { children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
				d: "M251.845416,97.6423982 L251.516654,96.6561113 L216.667852,5.75333996 C216.010327,3.9451474 214.695278,2.46571713 213.051466,1.47943028 C211.407655,0.493143425 209.599463,0 207.626889,0 C205.654315,0 203.846123,0.821905709 202.366692,1.9725737 C200.887262,3.12324169 199.736594,4.76705311 199.243451,6.73962681 L175.736947,78.7385669 L80.5602662,78.7385669 L57.053763,6.73962681 C56.5606196,4.93143425 55.4099516,3.28762283 53.9305213,1.9725737 C52.451091,0.821905709 50.6428985,0 48.6703248,0 C46.6977511,0 44.8895585,0.328762283 43.2457471,1.47943028 C41.6019357,2.46571713 40.2868865,3.9451474 39.629362,5.75333996 L4.78055991,96.6561113 L4.45179763,97.6423982 C-5.9042143,124.600905 2.97236735,155.011417 25.9857272,172.435818 L26.3144895,172.435818 C26.3144895,172.600199 79.4095983,212.380435 79.4095983,212.380435 L105.710581,232.270553 L121.655552,244.270377 C125.436318,247.229237 130.860896,247.229237 134.641662,244.270377 L150.586633,232.270553 L176.887615,212.380435 L230.311486,172.435818 L230.311486,172.435818 C253.324846,155.011417 262.037047,124.600905 251.681035,97.6423982 L251.845416,97.6423982 Z",
				fill: "#E24329"
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
				d: "M251.845416,97.6423982 L251.516654,96.6561113 C234.256634,100.272496 218.311663,107.505267 204.668028,117.696897 C204.503647,117.696897 163.243981,149.093696 128.066416,175.559059 C154.038637,195.284796 176.723234,212.380435 176.723234,212.380435 L230.147105,172.435818 L230.147105,172.435818 C253.160465,155.011417 261.872666,124.600905 251.516654,97.6423982 L251.845416,97.6423982 Z",
				fill: "#FC6D26"
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
				d: "M79.2452171,212.380435 L105.5462,232.270553 L121.491171,244.270377 C125.271937,247.229237 130.696514,247.229237 134.477281,244.270377 L150.422251,232.270553 L176.723234,212.380435 C176.723234,212.380435 154.038637,195.284796 128.066416,175.559059 C101.929815,195.284796 79.2452171,212.380435 79.2452171,212.380435 L79.2452171,212.380435 L79.2452171,212.380435 Z",
				fill: "#FCA326"
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
				d: "M51.4648042,117.696897 C37.8211694,107.505267 21.8761987,100.108115 4.61617877,96.6561113 L4.28741649,97.6423982 C-6.06859544,124.600905 2.80798621,155.011417 25.8213461,172.435818 L26.1501083,172.435818 C26.1501083,172.600199 79.2452171,212.380435 79.2452171,212.380435 C79.2452171,212.380435 101.929815,195.284796 128.066416,175.559059 C93.053233,149.093696 51.7935664,117.861279 51.4648042,117.696897 L51.4648042,117.696897 L51.4648042,117.696897 Z",
				fill: "#FC6D26"
			})
		] });
		$[0] = t0;
	} else t0 = $[0];
	let t1;
	if ($[1] !== props) {
		t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
			width: 24,
			height: 24,
			viewBox: "0 0 256 247",
			xmlns: "http://www.w3.org/2000/svg",
			preserveAspectRatio: "xMidYMid",
			fill: "currentColor",
			"aria-hidden": "true",
			...props,
			children: t0
		});
		$[1] = props;
		$[2] = t1;
	} else t1 = $[2];
	return t1;
}
function CheckIcon(props) {
	const $ = (0, react_compiler_runtime.c)(3);
	let t0;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M20 6 9 17l-5-5" });
		$[0] = t0;
	} else t0 = $[0];
	let t1;
	if ($[1] !== props) {
		t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
			width: 24,
			height: 24,
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			...props,
			children: t0
		});
		$[1] = props;
		$[2] = t1;
	} else t1 = $[2];
	return t1;
}
function ChannelsIcon(props) {
	const $ = (0, react_compiler_runtime.c)(9);
	let t0;
	let t1;
	let t2;
	let t3;
	let t4;
	let t5;
	let t6;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M4.9 16.1C1 12.2 1 5.8 4.9 1.9" });
		t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M7.8 4.7a6.14 6.14 0 0 0-.8 7.5" });
		t2 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
			cx: "12",
			cy: "9",
			r: "2"
		});
		t3 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M16.2 4.8c2 2 2.26 5.11.8 7.47" });
		t4 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M19.1 1.9a9.96 9.96 0 0 1 0 14.1" });
		t5 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M9.5 18h5" });
		t6 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "m8 22 4-11 4 11" });
		$[0] = t0;
		$[1] = t1;
		$[2] = t2;
		$[3] = t3;
		$[4] = t4;
		$[5] = t5;
		$[6] = t6;
	} else {
		t0 = $[0];
		t1 = $[1];
		t2 = $[2];
		t3 = $[3];
		t4 = $[4];
		t5 = $[5];
		t6 = $[6];
	}
	let t7;
	if ($[7] !== props) {
		t7 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
			width: 24,
			height: 24,
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			...props,
			children: [
				t0,
				t1,
				t2,
				t3,
				t4,
				t5,
				t6
			]
		});
		$[7] = props;
		$[8] = t7;
	} else t7 = $[8];
	return t7;
}
function ActivityIcon(props) {
	const $ = (0, react_compiler_runtime.c)(3);
	let t0;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2" });
		$[0] = t0;
	} else t0 = $[0];
	let t1;
	if ($[1] !== props) {
		t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
			width: 24,
			height: 24,
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			...props,
			children: t0
		});
		$[1] = props;
		$[2] = t1;
	} else t1 = $[2];
	return t1;
}
function TasksIcon(props) {
	const $ = (0, react_compiler_runtime.c)(7);
	let t0;
	let t1;
	let t2;
	let t3;
	let t4;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M13 5h8" });
		t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M13 12h8" });
		t2 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M13 19h8" });
		t3 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "m3 17 2 2 4-4" });
		t4 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "m3 7 2 2 4-4" });
		$[0] = t0;
		$[1] = t1;
		$[2] = t2;
		$[3] = t3;
		$[4] = t4;
	} else {
		t0 = $[0];
		t1 = $[1];
		t2 = $[2];
		t3 = $[3];
		t4 = $[4];
	}
	let t5;
	if ($[5] !== props) {
		t5 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
			width: 24,
			height: 24,
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			...props,
			children: [
				t0,
				t1,
				t2,
				t3,
				t4
			]
		});
		$[5] = props;
		$[6] = t5;
	} else t5 = $[6];
	return t5;
}
function AgentIcon(props) {
	const $ = (0, react_compiler_runtime.c)(8);
	let t0;
	let t1;
	let t2;
	let t3;
	let t4;
	let t5;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M12 8V4H8" });
		t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("rect", {
			width: "16",
			height: "12",
			x: "4",
			y: "8",
			rx: "2"
		});
		t2 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M2 14h2" });
		t3 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M20 14h2" });
		t4 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M15 13v2" });
		t5 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M9 13v2" });
		$[0] = t0;
		$[1] = t1;
		$[2] = t2;
		$[3] = t3;
		$[4] = t4;
		$[5] = t5;
	} else {
		t0 = $[0];
		t1 = $[1];
		t2 = $[2];
		t3 = $[3];
		t4 = $[4];
		t5 = $[5];
	}
	let t6;
	if ($[6] !== props) {
		t6 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
			width: 24,
			height: 24,
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			...props,
			children: [
				t0,
				t1,
				t2,
				t3,
				t4,
				t5
			]
		});
		$[6] = props;
		$[7] = t6;
	} else t6 = $[7];
	return t6;
}
function GitForkIcon(props) {
	const $ = (0, react_compiler_runtime.c)(7);
	let t0;
	let t1;
	let t2;
	let t3;
	let t4;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
			cx: "12",
			cy: "18",
			r: "3"
		});
		t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
			cx: "6",
			cy: "6",
			r: "3"
		});
		t2 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
			cx: "18",
			cy: "6",
			r: "3"
		});
		t3 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M18 9v2c0 .6-.4 1-1 1H7c-.6 0-1-.4-1-1V9" });
		t4 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M12 12v3" });
		$[0] = t0;
		$[1] = t1;
		$[2] = t2;
		$[3] = t3;
		$[4] = t4;
	} else {
		t0 = $[0];
		t1 = $[1];
		t2 = $[2];
		t3 = $[3];
		t4 = $[4];
	}
	let t5;
	if ($[5] !== props) {
		t5 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
			width: 16,
			height: 16,
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			...props,
			children: [
				t0,
				t1,
				t2,
				t3,
				t4
			]
		});
		$[5] = props;
		$[6] = t5;
	} else t5 = $[6];
	return t5;
}
function Layers2Icon(props) {
	const $ = (0, react_compiler_runtime.c)(4);
	let t0;
	let t1;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M13 13.74a2 2 0 0 1-2 0L2.5 8.87a1 1 0 0 1 0-1.74L11 2.26a2 2 0 0 1 2 0l8.5 4.87a1 1 0 0 1 0 1.74z" });
		t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "m20 14.285 1.5.845a1 1 0 0 1 0 1.74L13 21.74a2 2 0 0 1-2 0l-8.5-4.87a1 1 0 0 1 0-1.74l1.5-.845" });
		$[0] = t0;
		$[1] = t1;
	} else {
		t0 = $[0];
		t1 = $[1];
	}
	let t2;
	if ($[2] !== props) {
		t2 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
			width: 16,
			height: 16,
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			...props,
			children: [t0, t1]
		});
		$[2] = props;
		$[3] = t2;
	} else t2 = $[3];
	return t2;
}
function UsersRoundIcon(props) {
	const $ = (0, react_compiler_runtime.c)(5);
	let t0;
	let t1;
	let t2;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M18 21a8 8 0 0 0-16 0" });
		t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
			cx: "10",
			cy: "8",
			r: "5"
		});
		t2 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M22 20c0-3.37-2-6.5-4-8a5 5 0 0 0-.45-8.3" });
		$[0] = t0;
		$[1] = t1;
		$[2] = t2;
	} else {
		t0 = $[0];
		t1 = $[1];
		t2 = $[2];
	}
	let t3;
	if ($[3] !== props) {
		t3 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
			width: 16,
			height: 16,
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			...props,
			children: [
				t0,
				t1,
				t2
			]
		});
		$[3] = props;
		$[4] = t3;
	} else t3 = $[4];
	return t3;
}
function ArrowLeftIcon(props) {
	const $ = (0, react_compiler_runtime.c)(4);
	let t0;
	let t1;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "m12 19-7-7 7-7" });
		t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M19 12H5" });
		$[0] = t0;
		$[1] = t1;
	} else {
		t0 = $[0];
		t1 = $[1];
	}
	let t2;
	if ($[2] !== props) {
		t2 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
			width: 24,
			height: 24,
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			...props,
			children: [t0, t1]
		});
		$[2] = props;
		$[3] = t2;
	} else t2 = $[3];
	return t2;
}
function ZoomInIcon(props) {
	const $ = (0, react_compiler_runtime.c)(6);
	let t0;
	let t1;
	let t2;
	let t3;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
			cx: "11",
			cy: "11",
			r: "8"
		});
		t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("line", {
			x1: "21",
			x2: "16.65",
			y1: "21",
			y2: "16.65"
		});
		t2 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("line", {
			x1: "11",
			x2: "11",
			y1: "8",
			y2: "14"
		});
		t3 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("line", {
			x1: "8",
			x2: "14",
			y1: "11",
			y2: "11"
		});
		$[0] = t0;
		$[1] = t1;
		$[2] = t2;
		$[3] = t3;
	} else {
		t0 = $[0];
		t1 = $[1];
		t2 = $[2];
		t3 = $[3];
	}
	let t4;
	if ($[4] !== props) {
		t4 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
			width: 24,
			height: 24,
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			...props,
			children: [
				t0,
				t1,
				t2,
				t3
			]
		});
		$[4] = props;
		$[5] = t4;
	} else t4 = $[5];
	return t4;
}
function ZoomOutIcon(props) {
	const $ = (0, react_compiler_runtime.c)(5);
	let t0;
	let t1;
	let t2;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
			cx: "11",
			cy: "11",
			r: "8"
		});
		t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("line", {
			x1: "21",
			x2: "16.65",
			y1: "21",
			y2: "16.65"
		});
		t2 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("line", {
			x1: "8",
			x2: "14",
			y1: "11",
			y2: "11"
		});
		$[0] = t0;
		$[1] = t1;
		$[2] = t2;
	} else {
		t0 = $[0];
		t1 = $[1];
		t2 = $[2];
	}
	let t3;
	if ($[3] !== props) {
		t3 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
			width: 24,
			height: 24,
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			...props,
			children: [
				t0,
				t1,
				t2
			]
		});
		$[3] = props;
		$[4] = t3;
	} else t3 = $[4];
	return t3;
}
function FitViewIcon(props) {
	const $ = (0, react_compiler_runtime.c)(7);
	let t0;
	let t1;
	let t2;
	let t3;
	let t4;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M3 7V5a2 2 0 0 1 2-2h2" });
		t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M17 3h2a2 2 0 0 1 2 2v2" });
		t2 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M21 17v2a2 2 0 0 1-2 2h-2" });
		t3 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M7 21H5a2 2 0 0 1-2-2v-2" });
		t4 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
			cx: "12",
			cy: "12",
			r: "2"
		});
		$[0] = t0;
		$[1] = t1;
		$[2] = t2;
		$[3] = t3;
		$[4] = t4;
	} else {
		t0 = $[0];
		t1 = $[1];
		t2 = $[2];
		t3 = $[3];
		t4 = $[4];
	}
	let t5;
	if ($[5] !== props) {
		t5 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
			width: 24,
			height: 24,
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			...props,
			children: [
				t0,
				t1,
				t2,
				t3,
				t4
			]
		});
		$[5] = props;
		$[6] = t5;
	} else t5 = $[6];
	return t5;
}
function MaximizeIcon(props) {
	const $ = (0, react_compiler_runtime.c)(6);
	let t0;
	let t1;
	let t2;
	let t3;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("polyline", { points: "15 3 21 3 21 9" });
		t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("polyline", { points: "9 21 3 21 3 15" });
		t2 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("line", {
			x1: "21",
			x2: "14",
			y1: "3",
			y2: "10"
		});
		t3 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("line", {
			x1: "3",
			x2: "10",
			y1: "21",
			y2: "14"
		});
		$[0] = t0;
		$[1] = t1;
		$[2] = t2;
		$[3] = t3;
	} else {
		t0 = $[0];
		t1 = $[1];
		t2 = $[2];
		t3 = $[3];
	}
	let t4;
	if ($[4] !== props) {
		t4 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
			width: 24,
			height: 24,
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			...props,
			children: [
				t0,
				t1,
				t2,
				t3
			]
		});
		$[4] = props;
		$[5] = t4;
	} else t4 = $[5];
	return t4;
}
function MinimizeIcon(props) {
	const $ = (0, react_compiler_runtime.c)(6);
	let t0;
	let t1;
	let t2;
	let t3;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("polyline", { points: "4 14 10 14 10 20" });
		t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("polyline", { points: "20 10 14 10 14 4" });
		t2 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("line", {
			x1: "14",
			x2: "21",
			y1: "10",
			y2: "3"
		});
		t3 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("line", {
			x1: "3",
			x2: "10",
			y1: "21",
			y2: "14"
		});
		$[0] = t0;
		$[1] = t1;
		$[2] = t2;
		$[3] = t3;
	} else {
		t0 = $[0];
		t1 = $[1];
		t2 = $[2];
		t3 = $[3];
	}
	let t4;
	if ($[4] !== props) {
		t4 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
			width: 24,
			height: 24,
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			...props,
			children: [
				t0,
				t1,
				t2,
				t3
			]
		});
		$[4] = props;
		$[5] = t4;
	} else t4 = $[5];
	return t4;
}
function PullRequestIcon(props) {
	const $ = (0, react_compiler_runtime.c)(3);
	let t0;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M1.5 3.25a2.25 2.25 0 1 1 3 2.122v5.256a2.251 2.251 0 1 1-1.5 0V5.372A2.25 2.25 0 0 1 1.5 3.25Zm5.677-.177L9.573.677A.25.25 0 0 1 10 .854V2.5h1A2.5 2.5 0 0 1 13.5 5v5.628a2.251 2.251 0 1 1-1.5 0V5a1 1 0 0 0-1-1h-1v1.646a.25.25 0 0 1-.427.177L7.177 3.427a.25.25 0 0 1 0-.354ZM3.75 2.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm0 9.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm8.25.75a.75.75 0 1 0 1.5 0 .75.75 0 0 0-1.5 0Z" });
		$[0] = t0;
	} else t0 = $[0];
	let t1;
	if ($[1] !== props) {
		t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
			width: 16,
			height: 16,
			viewBox: "0 0 16 16",
			fill: "currentColor",
			"aria-hidden": "true",
			...props,
			children: t0
		});
		$[1] = props;
		$[2] = t1;
	} else t1 = $[2];
	return t1;
}
function PullRequestMergedIcon(props) {
	const $ = (0, react_compiler_runtime.c)(3);
	let t0;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M5.45 5.154A4.25 4.25 0 0 0 9.25 7.5h1.378a2.251 2.251 0 1 1 0 1.5H9.25A5.734 5.734 0 0 1 5 7.123v3.505a2.25 2.25 0 1 1-1.5 0V5.372a2.25 2.25 0 1 1 1.95-.218ZM4.25 13.5a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Zm8.5-4.5a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5ZM5 3.25a.75.75 0 1 0 0 .005V3.25Z" });
		$[0] = t0;
	} else t0 = $[0];
	let t1;
	if ($[1] !== props) {
		t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
			width: 16,
			height: 16,
			viewBox: "0 0 16 16",
			fill: "currentColor",
			"aria-hidden": "true",
			...props,
			children: t0
		});
		$[1] = props;
		$[2] = t1;
	} else t1 = $[2];
	return t1;
}
function PullRequestClosedIcon(props) {
	const $ = (0, react_compiler_runtime.c)(3);
	let t0;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M3.25 1A2.25 2.25 0 0 1 4 5.372v5.256a2.251 2.251 0 1 1-1.5 0V5.372A2.251 2.251 0 0 1 3.25 1Zm9.5 5.5a.75.75 0 0 1 .75.75v3.378a2.251 2.251 0 1 1-1.5 0V7.25a.75.75 0 0 1 .75-.75Zm-2.03-5.273a.75.75 0 0 1 1.06 0l.97.97.97-.97a.748.748 0 0 1 1.265.332.75.75 0 0 1-.205.729l-.97.97.97.97a.751.751 0 0 1-.018 1.042.751.751 0 0 1-1.042.018l-.97-.97-.97.97a.749.749 0 0 1-1.275-.326.749.749 0 0 1 .215-.734l.97-.97-.97-.97a.75.75 0 0 1 0-1.06ZM2.5 3.25a.75.75 0 1 0 1.5 0 .75.75 0 0 0-1.5 0ZM3.25 12a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm9.5 0a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Z" });
		$[0] = t0;
	} else t0 = $[0];
	let t1;
	if ($[1] !== props) {
		t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
			width: 16,
			height: 16,
			viewBox: "0 0 16 16",
			fill: "currentColor",
			"aria-hidden": "true",
			...props,
			children: t0
		});
		$[1] = props;
		$[2] = t1;
	} else t1 = $[2];
	return t1;
}
function IssueOpenIcon(props) {
	const $ = (0, react_compiler_runtime.c)(4);
	let t0;
	let t1;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M8 9.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" });
		t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM1.5 8a6.5 6.5 0 1 0 13 0 6.5 6.5 0 0 0-13 0Z" });
		$[0] = t0;
		$[1] = t1;
	} else {
		t0 = $[0];
		t1 = $[1];
	}
	let t2;
	if ($[2] !== props) {
		t2 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
			width: 16,
			height: 16,
			viewBox: "0 0 16 16",
			fill: "currentColor",
			"aria-hidden": "true",
			...props,
			children: [t0, t1]
		});
		$[2] = props;
		$[3] = t2;
	} else t2 = $[3];
	return t2;
}
function GitBranchIcon(props) {
	const $ = (0, react_compiler_runtime.c)(5);
	let t0;
	let t1;
	let t2;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M15 6a9 9 0 0 0-9 9V3" });
		t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
			cx: "18",
			cy: "6",
			r: "3"
		});
		t2 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
			cx: "6",
			cy: "18",
			r: "3"
		});
		$[0] = t0;
		$[1] = t1;
		$[2] = t2;
	} else {
		t0 = $[0];
		t1 = $[1];
		t2 = $[2];
	}
	let t3;
	if ($[3] !== props) {
		t3 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
			width: 24,
			height: 24,
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			...props,
			children: [
				t0,
				t1,
				t2
			]
		});
		$[3] = props;
		$[4] = t3;
	} else t3 = $[4];
	return t3;
}
function SupermeshIcon(props) {
	const $ = (0, react_compiler_runtime.c)(5);
	let t0;
	let t1;
	let t2;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("rect", {
			width: "8",
			height: "8",
			x: "3",
			y: "3",
			rx: "2"
		});
		t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M7 11v4a2 2 0 0 0 2 2h4" });
		t2 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("rect", {
			width: "8",
			height: "8",
			x: "13",
			y: "13",
			rx: "2"
		});
		$[0] = t0;
		$[1] = t1;
		$[2] = t2;
	} else {
		t0 = $[0];
		t1 = $[1];
		t2 = $[2];
	}
	let t3;
	if ($[3] !== props) {
		t3 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
			width: 24,
			height: 24,
			xmlns: "http://www.w3.org/2000/svg",
			viewBox: "0 0 24 24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "2",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			"aria-hidden": "true",
			...props,
			children: [
				t0,
				t1,
				t2
			]
		});
		$[3] = props;
		$[4] = t3;
	} else t3 = $[4];
	return t3;
}
// ../../../../node_modules/.pnpm/@reause+shared@0.1.9_react@18.3.1/node_modules/@reause/shared/dist/index.js
function promiseTimeout(ms, throwOnTimeout = false, reason = "Timeout") {
	return new Promise((resolve, reject) => {
		if (throwOnTimeout) setTimeout(reject, ms, reason);
		else setTimeout(resolve, ms);
	});
}
const assert = (condition, ...infos) => {
	if (!condition) console.warn(...infos);
};
function toValue(value) {
	if (Array.isArray(value) && value.length === 2 && typeof value[1] === "function") return value[0];
	if (value !== null && value !== void 0 && typeof value === "object" && "value" in value && !("addEventListener" in value)) return value.value;
	if (typeof value === "function") return value();
	return value;
}
function isTuple(state) {
	return Array.isArray(state) && state.length === 2 && typeof state[1] === "function";
}
function isObjectState$1(state) {
	return typeof state === "object" && state !== null && !Array.isArray(state) && "value" in state;
}
/**
* Combine controlled and uncontrolled state sources.
*
*/
function useControllableState(state, options = {}) {
	const { defaultValue, shouldUpdate = (prev, next) => !Object.is(prev, next), passive = false } = options;
	const controlled = isTuple(state) || isObjectState$1(state) || !passive;
	const externalValue = toValue(state);
	const initial = defaultValue === void 0 ? externalValue : typeof defaultValue === "function" ? defaultValue() : defaultValue;
	const [internal, setInternal] = (0, react.useState)(initial);
	const value = controlled ? externalValue : internal;
	const valueRef = (0, react.useRef)(value);
	const previousExternalRef = (0, react.useRef)(externalValue);
	valueRef.current = value;
	const stateRef = (0, react.useRef)(state);
	stateRef.current = state;
	(0, react.useEffect)(() => {
		if (passive && (typeof state === "function" || externalValue === null || typeof externalValue !== "object") && !isTuple(state) && !isObjectState$1(state) && !Object.is(previousExternalRef.current, externalValue) && shouldUpdate(valueRef.current, externalValue)) setInternal(externalValue);
		previousExternalRef.current = externalValue;
	}, [
		externalValue,
		passive,
		shouldUpdate
	]);
	return [value, (0, react.useCallback)((action) => {
		var _currentState$onChang;
		const prev = valueRef.current;
		const next = typeof action === "function" ? action(prev) : action;
		if (!shouldUpdate(prev, next)) return;
		const currentState = stateRef.current;
		if (isTuple(currentState)) currentState[1](next);
		else if (isObjectState$1(currentState)) (_currentState$onChang = currentState.onChange) === null || _currentState$onChang === void 0 || _currentState$onChang.call(currentState, next);
		else if (!controlled) setInternal(next);
		else assert(false, "useControllableState: `setValue` on a controlled source without a write channel (a plain value or getter with `passive: false`) is ignored. Pass a [value, setter] tuple, a { value, onChange } pair, or use `passive: true`.");
	}, [controlled, shouldUpdate])];
}
/**
* Map from react-use `useLatest`.
*
* @example
* const latest = useLatest(value)
*
* // scheduled now, reads whatever `value` is when the timer fires
* setTimeout(() => console.log(latest.current), 1000)
*
* @param value The value to track. Stored as-is on every render, so
* `undefined` and other falsy values are kept faithfully.
* @returns The ref object itself — the same identity across renders.
* @see https://github.com/streamich/react-use/blob/master/docs/useLatest.md
*/
function useLatest(value) {
	const ref = (0, react.useRef)(value);
	ref.current = value;
	return ref;
}
Map.prototype;
Set.prototype;
function noop() {}
// ../../../../node_modules/.pnpm/@reause+core@0.1.9_react@18.3.1/node_modules/@reause/core/dist/index.js
/**
* Default `onError` — mirrors upstream's `globalThis.reportError` fallback. `reportError` must be
* invoked with the global object as `this`, otherwise Chromium throws "Illegal invocation" for a
* detached call.
*/
function defaultOnError$3(e) {
	if (typeof globalThis.reportError === "function") globalThis.reportError(e);
}
function isPromiseLike(value) {
	return typeof (value === null || value === void 0 ? void 0 : value.then) === "function";
}
const EMPTY_DEPS = [];
function useAsync(evaluationCallback, initialState, options) {
	const { deps = EMPTY_DEPS, skipInitial: skipInitialOption, lazy = false, onEvaluating = noop, onError = defaultOnError$3 } = options !== null && options !== void 0 ? options : {};
	const skipInitial = skipInitialOption !== null && skipInitialOption !== void 0 ? skipInitialOption : lazy;
	const [state, setState] = useControllableState(initialState, { passive: true });
	const evaluationCallbackRef = (0, react.useRef)(evaluationCallback);
	evaluationCallbackRef.current = evaluationCallback;
	const skipInitialRef = (0, react.useRef)(skipInitial);
	skipInitialRef.current = skipInitial;
	const onEvaluatingRef = (0, react.useRef)(onEvaluating);
	onEvaluatingRef.current = onEvaluating;
	const onErrorRef = (0, react.useRef)(onError);
	onErrorRef.current = onError;
	const evaluationIdRef = (0, react.useRef)(0);
	const isMountedRef = (0, react.useRef)(true);
	const hasEvaluatedRef = (0, react.useRef)(false);
	(0, react.useEffect)(() => {
		const isFirstRun = !hasEvaluatedRef.current;
		hasEvaluatedRef.current = true;
		if (isFirstRun && skipInitialRef.current) return;
		const id = evaluationIdRef.current += 1;
		let hasFinished = false;
		let settled = false;
		const cancelCallbacks = [];
		const settle = () => {
			if (settled || !isMountedRef.current) return;
			settled = true;
			onEvaluatingRef.current(false);
		};
		const invalidate = () => {
			settle();
			if (!hasFinished) cancelCallbacks.splice(0, cancelCallbacks.length).forEach((cancelCallback) => cancelCallback());
		};
		onEvaluatingRef.current(true);
		try {
			const result = evaluationCallbackRef.current((cancelCallback) => {
				cancelCallbacks.push(cancelCallback);
			});
			if (isPromiseLike(result)) result.then((value) => {
				hasFinished = true;
				if (id === evaluationIdRef.current && isMountedRef.current) setState(value);
				settle();
			}, (error) => {
				hasFinished = true;
				onErrorRef.current(error);
				settle();
			});
			else {
				hasFinished = true;
				setState(result);
				settle();
			}
		} catch (error) {
			hasFinished = true;
			onErrorRef.current(error);
			settle();
		}
		return invalidate;
	}, deps);
	(0, react.useEffect)(() => {
		isMountedRef.current = true;
		return () => {
			isMountedRef.current = false;
		};
	}, []);
	return state;
}
/**
* Map from @vueuse/core `useMounted`
* (`source/vueuse/packages/core/useMounted/`).
*
* @example
* const isMounted = useMounted()
*/
function useMounted() {
	const [isMounted, setIsMounted] = (0, react.useState)(false);
	(0, react.useEffect)(() => {
		setIsMounted(true);
	}, []);
	return isMounted;
}
/**
* Map from react-use `useAsyncFn`
* (`source/react-use/src/useAsyncFn.ts`).
*
* Deviation from upstream: `deps` is not supported, and the reause-only
* `options.deep` extension that once replaced it is gone as well — the hook
* takes only `fn` and an optional `initialState`. The callback is therefore a
* fresh function on every render rather than a memoised one: it always reads
* the latest `fn` and state, at the cost of a new identity per render, so it
* must not be used as a dependency of `useMemo` / `useCallback` / `useEffect`.
*
* @example
* const [state, doFetch] = useAsyncFn(async (id: string) => {
*   const response = await fetch(`/api/item/${id}`)
*   return response.json()
* })
*
* // state: { loading: true } | { loading: false, value } | { loading: false, error }
* const value = await doFetch('42') // the raw promise is returned
*
* @example
* // the state before the first call can be seeded
* const [state, search] = useAsyncFn(async () => query(filters), { loading: false })
*
* @param fn The async function (or promise-returning function) to wrap.
* @param initialState The state before the first call. Defaults to
* `{ loading: false }` (upstream default).
* @returns The `[state, callback]` tuple — `state` is the `AsyncState` union
* and `callback` the async wrapper that also returns the raw promise.
* @see https://github.com/streamich/react-use/blob/master/docs/useAsyncFn.md
*/
function useAsyncFn(fn, initialState = { loading: false }) {
	const lastCallId = (0, react.useRef)(0);
	const isMountedRef = useLatest(useMounted());
	const [state, set] = (0, react.useState)(initialState);
	const callback = (...args) => {
		const callId = ++lastCallId.current;
		if (!state.loading) set((prevState) => ({
			...prevState,
			loading: true
		}));
		return fn(...args).then((value) => {
			if (isMountedRef.current && callId === lastCallId.current) set({
				value,
				loading: false
			});
			return value;
		}, (error) => {
			if (isMountedRef.current && callId === lastCallId.current) set({
				error,
				loading: false
			});
			return error;
		});
	};
	return [state, callback];
}
/**
* Default `onError` — mirrors upstream's `globalThis.reportError` fallback. `reportError` must be
* invoked with the global object as `this`, otherwise Chromium throws "Illegal invocation" for a
* detached call.
*/
function defaultOnError$2(e) {
	if (typeof globalThis.reportError === "function") globalThis.reportError(e);
}
/**
* Map from @vueuse/core `useAsyncState`
* (`source/vueuse/packages/core/useAsyncState/`).
*
* @example
* const { state, setState, isReady, isLoading, error, execute } = useAsyncState(
*   fetchData,
*   initialData,
* )
* // pass `immediate: false` and call `execute()` manually instead
* setState(nextData) // write `state` without re-executing
*
* @see https://vueuse.org/core/useAsyncState/
*/
function useAsyncState(promise, initialState, options) {
	const { immediate = true, delay = 0, onError = defaultOnError$2, onSuccess = noop, resetOnExecute = true, throwError } = options || {};
	const [state, setStateInternal] = (0, react.useState)(() => initialState);
	const [isReady, setIsReady] = (0, react.useState)(false);
	const [isLoading, setIsLoading] = (0, react.useState)(false);
	const [error, setError] = (0, react.useState)(void 0);
	const promiseRef = (0, react.useRef)(promise);
	promiseRef.current = promise;
	const initialStateRef = (0, react.useRef)(initialState);
	initialStateRef.current = initialState;
	const delayRef = (0, react.useRef)(delay);
	delayRef.current = delay;
	const immediateRef = (0, react.useRef)(immediate);
	immediateRef.current = immediate;
	const resetOnExecuteRef = (0, react.useRef)(resetOnExecute);
	resetOnExecuteRef.current = resetOnExecute;
	const throwErrorRef = (0, react.useRef)(!!throwError);
	throwErrorRef.current = !!throwError;
	const onSuccessRef = (0, react.useRef)(onSuccess);
	onSuccessRef.current = onSuccess;
	const onErrorRef = (0, react.useRef)(onError);
	onErrorRef.current = onError;
	const liveRef = (0, react.useRef)({
		state,
		isReady,
		isLoading,
		error
	});
	const executionsCountRef = (0, react.useRef)(0);
	const loadingRef = (0, react.useRef)(false);
	const waitersRef = (0, react.useRef)([]);
	const setState = (0, react.useCallback)((action) => {
		const prev = liveRef.current.state;
		const next = typeof action === "function" ? action(prev) : action;
		liveRef.current.state = next;
		setStateInternal(next);
	}, []);
	const execute = (0, react.useCallback)((delay = 0, ...args) => {
		const executionId = executionsCountRef.current += 1;
		const nextState = resetOnExecuteRef.current ? initialStateRef.current : liveRef.current.state;
		if (resetOnExecuteRef.current) setStateInternal(nextState);
		liveRef.current = {
			state: nextState,
			isReady: false,
			isLoading: true,
			error: void 0
		};
		setError(void 0);
		setIsReady(false);
		loadingRef.current = true;
		setIsLoading(true);
		return (async () => {
			if (delay > 0) await promiseTimeout(delay);
			const pending = typeof promiseRef.current === "function" ? promiseRef.current(...args) : promiseRef.current;
			try {
				const data = await pending;
				if (executionId === executionsCountRef.current) {
					setStateInternal(data);
					setIsReady(true);
					liveRef.current.state = data;
					liveRef.current.isReady = true;
				}
				onSuccessRef.current(data);
				return data;
			} catch (e) {
				if (executionId === executionsCountRef.current) {
					setError(e);
					liveRef.current.error = e;
				}
				onErrorRef.current(e);
				if (throwErrorRef.current) throw e;
				return;
			} finally {
				if (executionId === executionsCountRef.current) {
					loadingRef.current = false;
					setIsLoading(false);
					liveRef.current.isLoading = false;
				}
			}
		})();
	}, []);
	const base = {
		get state() {
			return liveRef.current.state;
		},
		get isReady() {
			return liveRef.current.isReady;
		},
		get isLoading() {
			return liveRef.current.isLoading;
		},
		get error() {
			return liveRef.current.error;
		},
		setState,
		execute,
		executeImmediate: (0, react.useCallback)((...args) => execute(0, ...args), [execute])
	};
	const baseRef = (0, react.useRef)(base);
	baseRef.current = base;
	const waitUntilIsLoaded = (0, react.useCallback)(() => {
		return new Promise((resolve) => {
			if (!loadingRef.current) {
				resolve(baseRef.current);
				return;
			}
			waitersRef.current.push({ resolve });
		});
	}, []);
	(0, react.useEffect)(() => {
		if (immediateRef.current) execute(delayRef.current);
	}, [execute]);
	(0, react.useEffect)(() => {
		if (isLoading) return;
		const waiters = waitersRef.current;
		waitersRef.current = [];
		waiters.forEach((waiter) => waiter.resolve(baseRef.current));
	}, [isLoading]);
	const shell = Object.create(base);
	shell.then = function then(onFulfilled, onRejected) {
		return waitUntilIsLoaded().then(onFulfilled, onRejected);
	};
	return shell;
}
(0, react.createContext)(void 0);
/mac|iphone|ipod|ipad/i.test(typeof navigator === "undefined" ? "" : navigator.platform);
/**
* Map from @vueuse/core `useTimeoutPoll`
* (`source/vueuse/packages/core/useTimeoutPoll/`).
*
* @example
* const { isActive, pause, resume } = useTimeoutPoll(fetchData, 1000)
*/
function useTimeoutPoll(fn, interval, options = {}) {
	const { immediate = true, immediateCallback = false } = options;
	const fnRef = (0, react.useRef)(fn);
	fnRef.current = fn;
	const intervalRef = (0, react.useRef)(interval);
	intervalRef.current = interval;
	const immediateCallbackRef = (0, react.useRef)(immediateCallback);
	immediateCallbackRef.current = immediateCallback;
	const [isActive, setIsActive] = (0, react.useState)(false);
	const isActiveRef = (0, react.useRef)(false);
	const timerRef = (0, react.useRef)(null);
	function clearTimer() {
		if (timerRef.current !== null) {
			clearTimeout(timerRef.current);
			timerRef.current = null;
		}
	}
	function schedule() {
		clearTimer();
		timerRef.current = setTimeout(loop, intervalRef.current);
	}
	async function loop() {
		timerRef.current = null;
		if (!isActiveRef.current) return;
		await fnRef.current();
		if (isActiveRef.current) schedule();
	}
	const pause = (0, react.useCallback)(() => {
		isActiveRef.current = false;
		setIsActive(false);
		clearTimer();
	}, []);
	const resume = (0, react.useCallback)(() => {
		if (isActiveRef.current) return;
		isActiveRef.current = true;
		setIsActive(true);
		if (immediateCallbackRef.current) fnRef.current();
		schedule();
	}, []);
	(0, react.useEffect)(() => {
		if (immediate) resume();
		return () => {
			pause();
		};
	}, [
		immediate,
		pause,
		resume
	]);
	return {
		isActive,
		pause,
		resume
	};
}
// src/client/config/context.ts
const PluginContext = (0, react.createContext)({
	ctx: {},
	t: noop,
	useStore: {},
	actions: {}
});
// src/client/config/query-keys.ts
const keys = {
	project: ["project"],
	ticket: ["ticket"],
	ticketPage: (page, pageSize, filters) => filters ? [
		"ticket",
		"page",
		page,
		pageSize,
		filters
	] : [
		"ticket",
		"page",
		page,
		pageSize
	],
	ticketCount: ["ticket", "count"],
	ticketCountFiltered: (filters) => [
		"ticket",
		"count",
		filters
	],
	topic: ["topic"],
	topicPage: (page, pageSize, filters) => [
		"topic",
		"page",
		page,
		pageSize,
		filters
	],
	topicCount: (filters) => [
		"topic",
		"count",
		filters
	],
	ticketCurrent: ["ticket", "current"],
	ticketDetail: (id) => ["ticket", id],
	worker: ["worker"],
	supervisor: ["supervisor"],
	scope: ["scope"],
	node: ["node"],
	edge: ["edge"],
	group: ["group"],
	status: ["status"],
	message: ["message"],
	pending: ["pending"],
	delivery: ["delivery"],
	thread: ["thread"],
	trigger: ["trigger"],
	subscription: ["subscription"],
	channel: ["channel"],
	setting: ["setting"],
	agentModel: ["agent", "model"],
	agentModelCatalog: [
		"agent",
		"model",
		"catalog"
	],
	agentPreset: ["agent", "preset"],
	sessionRole: ["session", "role"],
	sessionContext: (id) => [
		"session",
		id,
		"context"
	],
	sessionMailbox: (id) => [
		"session",
		id,
		"mailbox"
	],
	channelAuthentication: (id, authenticationId) => [
		"channel",
		id,
		"authentication",
		authenticationId
	]
};
// src/client/locale/index.ts
const dicts = {
	zh: {
		panel: "Supermesh",
		title: "Supermesh",
		desc: "多渠道协作与任务编排",
		openMainSession: "打开主会话",
		mailboxTitle: "邮箱",
		mailboxNotification: "通知",
		mailboxNotificationDescription: "这条通知触发了本轮回复。",
		triggerWorkerAgent: "执行会话",
		mailboxPending: "待处理 {count}",
		mailboxPendingStatus: "待处理",
		mailboxStalled: "投递受阻",
		tabsLabel: "面板分区",
		tabOverview: "概览",
		tabTickets: "任务",
		tabTriggers: "触发",
		tabChannels: "渠道",
		tabSettings: "设置",
		settingDescription: "管理管理员、项目范围、智能体与运行参数。",
		settingNavigation: "设置分类",
		settingGeneral: "通用设置",
		settingGeneralDescription: "配置管理员白名单、触发策略与会话归档。",
		settingAdministrators: "管理员",
		settingAdministratorsHelp: "仅名单内的人类账号可触发新任务，留空则暂停新派工。",
		settingAdministratorsAdd: "添加",
		settingAdministratorsPlaceholder: "输入登录名，回车确认",
		settingAdministratorsInvalid: "请输入有效的平台登录名（不含 @、空格或 URL），最多 100 个。",
		settingAdministratorsRemove: "移除 {name}",
		settingInferred: "非提及消息策略",
		settingInferredHelp: "收到未 @ bot 的评论或 Issue 时的处理方式。",
		settingInferredOff: "只记录",
		settingInferredOffDesc: "仅保留在触发时间线，不进入流程",
		settingInferredObserve: "只分诊",
		settingInferredObserveDesc: "进入流程分诊，但不自动建票",
		settingInferredAuto: "允许建票",
		settingInferredAutoDesc: "允许作为候选自动开票派工",
		settingGeneralSaveFailed: "通用设置保存失败，请重试。",
		settingSaveFailed: "设置保存失败，请重试。",
		settingAddRepository: "新增仓库",
		settingRemoteUrl: "Git remote 地址",
		settingWorkspaceName: "工作区名称",
		settingAddRepositoryHelp: "输入 GitHub 或 GitLab remote，将克隆仓库并创建工作区。",
		settingAddingRepository: "正在新增…",
		settingRepositoryCreated: "仓库和工作区已创建",
		settingRepositoryRefreshFailed: "仓库和工作区已创建，列表刷新失败，请点击刷新项目列表。",
		settingRepositoryRemoteHelp: "支持 HTTPS 与 SSH 地址，不接受本地路径或内嵌凭据。",
		settingRepositoryNameHelp: "默认使用 [平台]/[仓库名称]，可自定义。",
		settingRepositoryAddFailed: "新增仓库失败，请检查地址和访问权限。",
		settingCancel: "取消",
		settingExecution: "执行与合并",
		settingExecutionDescription: "控制执行并发、后台时限与 PR 自动合并策略。",
		settingDelivery: "消息投递",
		settingDeliveryDescription: "控制投递失败阈值与指数退避重试上限。",
		settingUnsaved: "有未保存的修改",
		settingProjects: "项目范围",
		settingProjectsDescription: "管理已关联 Git 仓库的工作区，开启后接收对应项目事件。",
		settingSelectProject: "启用项目 {name}",
		settingOpenSession: "打开会话",
		settingOpenRepository: "打开仓库",
		settingEnabledCount: "已启用 {enabled} / {total}",
		settingCollectionOk: "采集正常 · {time}",
		settingCollectionFailed: "采集失败：{reasons} · {time}",
		settingCollectionReasonRepositoryMismatch: "仓库归属校验失败",
		settingCollectionReasonInvalidHost: "站点地址无效",
		settingCollectionReasonNotLoggedIn: "Token 无效或未登录",
		settingCollectionReasonForbidden: "权限不足",
		settingCollectionReasonNotFound: "仓库不存在或不可见",
		settingCollectionReasonRateLimited: "触发限流",
		settingCollectionReasonChannelDisabled: "渠道已关闭",
		settingCollectionReasonUnknownRepository: "远程仓库无法识别",
		settingCollectionReasonAccountMismatch: "机器人账号不匹配",
		settingCollectionReasonIdentityChanged: "环境身份已变化",
		settingCollectionReasonInvalidResponse: "响应格式异常",
		settingCollectionReasonRemoteRejected: "远端拒绝请求",
		settingCollectionReasonTransport: "网络或传输失败",
		settingRefresh: "刷新",
		settingSearchProjects: "搜索项目或仓库",
		settingLastSynced: "最近刷新",
		settingNoMatchingProjects: "没有匹配的项目",
		settingNoMatchingProjectsHelp: "尝试其他关键词，或清除搜索。",
		settingNoProjects: "还没有 Git 项目",
		settingNoProjectsHelp: "添加已配置 remote 的 Git 工作区后刷新即可发现。",
		settingClearSearch: "清除搜索",
		settingAgents: "智能体",
		settingAgentsHelp: "为各角色指定模型与推理等级；执行会话可自由选择继承的 DSH 预设。",
		settingAgentsLoading: "正在加载模型目录…",
		settingAgentsEmpty: "当前没有可用模型，请先在 DSH 设置 → 模型中配置提供商。",
		settingAgentsFailed: "保存失败，请重试。",
		settingAgentsMain: "主编排",
		settingAgentsMainDesc: "统筹跨项目话题分诊与人工沟通",
		settingAgentsProject: "项目编排",
		settingAgentsProjectDesc: "按仓库管理任务、派工与进度跟进",
		settingAgentsSupervisor: "临时协调者",
		settingAgentsSupervisorDesc: "跨项目多任务联合推进与依赖协调",
		settingAgentsWorker: "执行会话",
		settingAgentsWorkerDesc: "在独立 worktree 中编码、测试并提交 PR",
		settingAgentsDefault: "DSH 当前默认：{model}",
		settingAgentsDefaultUnavailable: "DSH 默认模型暂不可用",
		settingAgentsCatalogError: "无法加载模型目录：{error}",
		settingWorkerPreset: "继承预设",
		settingWorkerPresetDefaultTag: "默认",
		settingWorkerPresetDefault: "沿用默认（{name}）",
		settingWorkerPresetDefaultDesc: "跟随 DSH 全局默认预设",
		settingWorkerPresetFailed: "预设保存失败，请重试。",
		settingWorkerPresetBroken: "加载失败",
		modelProviderAccount: "DeepSeek 账号",
		modelTriggerFallback: "请选择模型",
		modelTriggerLoading: "正在加载模型…",
		modelTriggerAria: "选择模型，当前 {model}",
		modelTriggerAriaEffort: "选择模型，当前 {model}，推理等级 {effort}",
		modelMenuAria: "模型与推理等级",
		modelMenuModel: "模型",
		modelMenuEffort: "推理等级",
		modelEffortDefault: "Default",
		modelStatusLoading: "正在刷新模型列表…",
		modelSearchPlaceholder: "搜索模型…",
		modelSearchClear: "清除搜索",
		modelSearchEmpty: "没有匹配的模型。",
		modelEmpty: "暂无可用模型",
		modelEmptyEfforts: "当前模型未提供推理等级。",
		modelRetry: "重新加载",
		modelGroupFailed: "{name} 加载失败：{message}",
		settingAutoArchiveWorkers: "自动清理会话",
		settingAutoArchiveWorkersHelp: "任务完成后自动归档执行会话，工作树按官方规则清理。",
		settingAutoMerge: "自动合并 PR",
		settingAutoMergeHelp: "满足改动上限时，使用默认 gh 账号为当前 HEAD 开启平台自动合并。",
		settingMaxWorkers: "Worker 并发上限",
		settingMaxWorkersHelp: "同时运行的执行会话数量上限，超出后自动排队。",
		settingBackgroundLimit: "后台工作时限",
		settingBackgroundLimitHelp: "后台任务达到时限后自动停止并退回等待。",
		settingAutoMergeLines: "改动行数上限",
		settingAutoMergeLinesHelp: "新增与删除行数总和须严格小于此值。",
		settingDeliveryAttempts: "投递失败次数上限",
		settingDeliveryAttemptsHelp: "连续失败达到此次数后标记为投递受阻。",
		settingRetryCeiling: "投递重试间隔上限",
		settingRetryCeilingHelp: "失败后从 2 秒起指数退避，最高不超过此间隔。",
		settingWorkersUnit: "个",
		settingMinutesUnit: "分钟",
		settingLinesUnit: "行",
		settingAttemptsUnit: "次",
		settingSecondsUnit: "秒",
		settingRange: "范围 {min}–{max}",
		settingDiscard: "撤销修改",
		settingSave: "保存参数",
		settingInvalid: "请填写允许范围内的整数。",
		settingSaved: "已保存。",
		settingRefreshed: "项目列表已刷新。",
		settingProjectSaved: "项目状态已更新。",
		channelDescription: "连接代码托管与协作平台，统一接收事件并派发任务。",
		channelSingleAccount: "每个渠道仅配置一个全局账号，所有关联项目共用。",
		channelGithubDescription: "接收 GitHub Issue、PR 与评论，通过专属 bot 账号协作。",
		channelGitlabDescription: "接收 GitLab Issue 与合并请求，同时支持自建实例。",
		channelFeishuDescription: "通过飞书接收协作消息与任务。",
		channelConnected: "已连接",
		channelEnabled: "已开启",
		channelConfigured: "已配置",
		channelEnable: "开启",
		channelDisable: "关闭",
		channelCancel: "取消",
		channelDelete: "删除",
		channelDeleteTitle: "删除凭证？",
		channelDeleteDescription: "删除后将关闭该渠道，需要重新授权才能继续接收消息。",
		channelDeleteConfirm: "删除凭证",
		channelDeleteFailed: "删除凭证失败，请重试。",
		channelDeleting: "正在删除…",
		channelDisabled: "已关闭",
		channelGitlabConfiguredUnsupported: "已配置 · 接收暂不支持",
		channelDisconnected: "未连接",
		channelNotConfigured: "未配置",
		channelUnsupported: "暂不支持",
		channelConfigure: "配置渠道",
		channelSettings: "渠道设置",
		channelBack: "返回渠道",
		channelMissing: "请先选择一个渠道",
		channelUninstalled: "渠道插件未安装或已停用",
		channelDetailsUnavailable: "渠道详情不可用，请安装并启用对应插件。",
		channelEmpty: "尚未安装渠道插件",
		channelEmptyDescription: "安装 GitHub、GitLab 或其他 Supermesh 渠道插件后，在这里配置连接。",
		channelFeishuUnavailable: "飞书渠道尚未开放配置，请先使用 GitHub 或 GitLab。",
		channelPreview: "配置预览",
		channelUnavailable: "登录与保存服务尚未接入。此页面不会保存配置或接收真实 Token，也不会改变系统 CLI 的登录状态。",
		channelSite: "服务站点",
		channelSiteDescription: "GitLab 官方站和自建站共用同一个渠道，不额外创建账号。",
		channelHost: "GitLab 站点",
		channelHostHelp: "默认使用 gitlab.com；自建实例请填写站点根地址（https:// 或纯 http://），不含项目路径。",
		channelHostInvalid: "请输入有效的站点地址（https:// 或 http://），不要包含账号、密码、项目路径、查询参数或片段。",
		channelHostInsecure: "纯 HTTP 会以明文传输 Token 与仓库内容，仅建议在可信内网使用。",
		channelAdministratorsMissing: "未配置管理员：@bot 和新建话题都不会进入流程。",
		channelAdministratorsConfigure: "去设置管理员",
		channelLastDropNotAdministrator: "最近丢弃：{actor} 不在管理员名单（{time}）。",
		channelAccount: "渠道账号",
		channelAccountDescription: "通过授权登录或 Token 验证账号，保存实际登录身份。",
		channelCommitName: "Git 提交名称",
		channelCommitEmail: "Git 提交邮箱",
		channelCommitHelp: "平台按邮箱归属提交，名字只影响显示；留空时使用渠道账号的 noreply 地址。",
		channelCommitEmailMismatchTitle: "提交邮箱不属于渠道账号",
		channelCommitEmailMismatchDescription: "{email} 归属另一个账号，提交会记到那个人名下，审计与隐私都会受影响。渠道账号的 noreply 地址是 {suggestion}。确认后仍会保存。",
		channelCommitEmailMismatchConfirm: "仍然保存",
		channelLoginMethod: "登录方式",
		channelAuthorize: "授权登录",
		channelAuthorizeRecommended: "推荐",
		channelToken: "填写 Token",
		channelAuthorizeDescription: "通过 GitHub CLI 完成授权登录，授权提示和验证码会显示在下方。",
		channelAuthorizeAction: "登录 {name}",
		channelTokenLabel: "Personal Access Token",
		channelTokenPlaceholder: "填写 Personal Access Token",
		channelTokenDescription: "Token 经服务端验证，实际账号与凭据保存到宿主服务；验证失败不会标记为已登录。",
		channelTokenDisabled: "验证接口未接入，暂不接受真实 Token。",
		channelSave: "验证并保存",
		channelGithubAvailability: "支持 GitHub CLI 授权登录及 Token 验证，使用 Supermesh 独立凭据，不改变系统 CLI 的登录状态。",
		channelGitlabAvailability: "支持 GitLab 官方站与自建站，通过 Token 验证实际账号并接收项目事件。",
		channelCredentialManaged: "宿主凭据服务",
		channelCredentialSaved: "已保存，Token 不会回显",
		channelCredentialMissing: "尚未配置凭据",
		channelAuthorizeUnavailable: "网页授权登录暂未接入，请使用填写 Token。",
		channelSaveConfiguration: "保存配置",
		channelSaving: "保存中…",
		channelSaved: "配置已保存。",
		channelGitlabSaved: "配置已保存。",
		channelGitlabAuthRejected: "凭据被拒绝（401）。请检查 Token 是否有效、是否过期，并确认站点地址是否正确。",
		channelSaveFailed: "保存失败，请检查站点、账号、提交身份与凭据后重试。",
		channelListenerEnabled: "开启监听",
		channelGitlabTokenDescription: "通过所选 GitLab 站点验证 Token 和实际账号；凭据保存到宿主凭据服务，不会回显。",
		graphBackground: "后台运行",
		graphDeliveryFailed: "投递受阻",
		ticketStatusQueued: "排队中",
		ticketStatusCancelled: "已取消",
		ticketStatusPaused: "已暂停",
		ticketPause: "暂停任务",
		ticketResume: "恢复任务",
		ticketCancel: "取消任务",
		ticketCancelTitle: "取消这个任务？",
		ticketCancelDescription: "取消后任务会停止运行并标记为已取消，未完成的邮件会一并关闭。此操作不可撤销。",
		ticketCancelConfirm: "确认取消",
		ticketCancelling: "正在取消…",
		ticketCancelDismiss: "返回",
		ticketDurationUnknown: "暂无时长",
		graphNotCreated: "尚未创建",
		graphActive: "运行中",
		graphQueued: "排队中",
		graphDone: "已完成",
		graphCancelled: "已取消",
		channelAuthPending: "等待授权完成",
		channelAuthStarting: "正在启动登录…",
		channelAuthSucceeded: "登录成功",
		channelAuthFailed: "登录失败，请重试。",
		channelAuthOutput: "登录输出",
		channelAuthCode: "授权验证码",
		channelAuthCopyCode: "复制验证码",
		channelAuthCopied: "已复制",
		channelAuthCopyFailed: "复制失败，请手动选择验证码。",
		channelAuthOpenVerification: "打开授权页面",
		channelGithubAuthorizeDescription: "通过 GitHub CLI（gh auth login）完成授权登录，授权提示和验证码会显示在下方。",
		channelGitlabAuthorizeDescription: "通过 GitLab CLI（glab auth login）登录所选站点，登录提示会显示在下方。",
		channelGithubWorkerIdentity: "GitHub 请求按需读取本渠道凭据，并清除继承环境中的冲突 Token；授权使用独立的 gh 配置目录。",
		channelGitlabWorkerIdentity: "GitLab 请求按需读取本渠道凭据；glab 登录使用独立配置目录，不覆盖系统登录状态。",
		channelIdentity: "凭证与执行环境",
		channelCredentialLocation: "凭证目录",
		channelCredentialProtection: "Token / cookie 不进入数据库、浏览器持久化或普通配置。数据库只记录账号与登录状态。",
		channelWorkerIdentity: "GitHub 请求从宿主凭据服务按需取得本渠道 Token，并清除继承环境中的冲突 Token；不会改变系统 CLI 登录状态。",
		channelSecurityNotice: "这不是安全隔离边界：同一系统用户仍可绕过默认配置。需要真正隔离时，应使用独立的操作系统用户。",
		sessionListNotReady: "会话列表未就绪",
		sessionNotListed: "会话未被列出",
		overviewDemo: "示例数据",
		overviewDemoDescription: "当前为界面模板，渠道、消息、任务与编排关系均使用示例数据。",
		overviewChannels: "监听渠道",
		overviewReceived: "近期接收",
		overviewLastDay: "24h",
		overviewTaskSummary: "任务近况",
		overviewMore: "更多",
		overviewMoreChannels: "前往渠道页",
		overviewMoreActivity: "前往触发页",
		overviewMoreTasks: "前往任务页",
		overviewConnected: "监听中",
		overviewDisconnected: "未连接",
		overviewOtherChannel: "在渠道页配置账号与连接",
		overviewPerHour: "/h",
		overviewTotalMessages: "总消息",
		overviewFiltered: "已过滤",
		overviewItems: "条",
		overviewAdded: "新增",
		overviewInProgress: "进行中",
		overviewCompleted: "已完成",
		overviewBlocked: "阻塞",
		overviewTaskChart: "任务状态分布",
		overviewActivityChart: "最近 24 小时接收趋势",
		overviewRecent: "近期任务",
		overviewHierarchy: "代理层级",
		overviewTaskViews: "概览视图",
		overviewTaskRemote: "远程连接｜远端一键安装支持重新安装按钮",
		overviewTaskLogin: "登录测试不稳定",
		overviewTaskApi: "校对 API 响应规范",
		overviewStatusReview: "待审核",
		overviewStatusRunning: "运行中",
		ticketStatusIdle: "等待触发",
		overviewStatusIntervention: "异常",
		overviewSource: "触发来源",
		overviewDuration: "耗时",
		overviewSleepDuration: "休眠时间",
		overviewTriggerRunning: "运行中",
		overviewInterventionReason: "等待人工确认 API 规范差异",
		overviewOpenDetails: "打开详情",
		overviewOpenPr: "打开 PR",
		overviewOpenSession: "打开会话",
		overviewUnavailable: "尚未接入真实会话或 PR",
		ticketDetail: "任务详情",
		ticketBack: "返回",
		ticketId: "任务编号",
		ticketProject: "关联项目",
		ticketProjectEmpty: "未关联项目",
		ticketChannel: "触发渠道",
		ticketChannelConnected: "已连接",
		ticketExecutionBranch: "执行分支",
		ticketExecutionDuration: "执行耗时",
		ticketWaitDuration: "等待时长",
		ticketBranchPending: "待创建",
		ticketArrivedAgo: "{count} 小时前",
		ticketIssues: "关联 Issue",
		ticketIssueCount: "共 {total} 条，{open} 条未关闭",
		ticketIssueOpen: "未关闭",
		ticketIssueClosed: "已关闭",
		ticketIssuesEmpty: "暂无关联 Issue",
		ticketIssueToken: "认证模块在并发请求下 Token 校验偶发 401",
		ticketIssueArchived: "设置页缺少「已归档会话」分区，导致无法删除会话",
		ticketDependencies: "依赖任务",
		ticketDependenciesEmpty: "暂无上游依赖任务（无阻塞）",
		ticketRelatedTasks: "关联任务",
		ticketRelatedTasksEmpty: "暂无下属或平行关联任务",
		ticketSupervisorEmpty: "暂未指派独立代理。创建任务会话时，由全局集群分配资源、分析并派发任务。",
		ticketArrivals: "到达记录",
		ticketArrivalsEmpty: "暂无到达记录",
		ticketArrivalResearch: "@bot 请以只读方式排查登录测试不稳定的原因",
		ticketArrivalLinkedIssue: "已关联 GitHub Issue",
		ticketArrivalProject: "已匹配项目路由",
		ticketArrivalCreated: "已接收触发消息并创建任务",
		ticketArrivalPullRequest: "已接收 GitHub PR 触发消息",
		ticketExpandArrivals: "展开更多",
		ticketCollapseArrivals: "收起记录",
		ticketResend: "重新发送",
		ticketExecutionUnavailable: "示例任务未绑定可打开的执行会话",
		ticketResendUnavailable: "尚未创建执行会话；接入任务服务后可重新发送。",
		ticketPrBlocked: "需处理",
		ticketPrOpen: "进行中",
		ticketPrDraft: "草稿",
		ticketPrMerged: "已合并",
		ticketPrClosed: "已关闭",
		ticketNotFound: "未找到此任务",
		ticketNotFoundDescription: "任务可能尚未载入或已被移除，请返回任务页查看。",
		ticketTitle: "任务列表",
		ticketListDescription: "查看任务状态、触发来源与执行详情。",
		ticketSummary: "任务概况，点击筛选任务状态",
		ticketSummaryAll: "全部任务",
		ticketItemsUnit: "个任务",
		ticketSearch: "搜索任务编号、标题、描述、项目或 PR",
		ticketProjectFilter: "按项目筛选",
		ticketAllProjects: "全部项目",
		ticketStatusFilter: "按状态筛选",
		ticketAllStatuses: "全部状态",
		ticketHasPrOnly: "仅看含 PR",
		ticketResultCount: "当前显示 {count} / 共 {total} 个任务",
		ticketFilteredEmpty: "没有匹配的任务",
		ticketFilteredEmptyDescription: "可以尝试调整关键词或清除当前筛选条件。",
		graphTitle: "代理编排层级",
		graphDescription: "查看渠道、主编排、项目路由、任务与执行会话的实时编排关系。",
		overviewTasksEmpty: "暂无任务",
		overviewTasksEmptyDescription: "渠道消息进入编排并创建任务后，会显示在这里。",
		overviewChannelsEmpty: "暂无渠道",
		overviewChannelsEmptyDescription: "在渠道页面配置账号与连接。",
		graphChannel: "渠道",
		graphOrchestrator: "主编排",
		graphRoute: "项目路由",
		graphTask: "任务",
		graphSession: "执行会话",
		graphWaiting: "等待创建",
		graphAssociation: "关联",
		graphDependency: "依赖",
		graphFlow: "调度",
		graphSupervisor: "Supervisor",
		graphSelection: "选中节点",
		graphLoading: "正在载入代理关系",
		graphEmpty: "暂无运行中的代理",
		graphEmptyDescription: "代理开始运行后，层级关系会自动出现在这里。",
		graphUnavailable: "暂时无法读取代理列表",
		graphUnavailableDescription: "请确认会话服务已连接；这里不会使用示例代理代替实时数据。",
		graphIdle: "未运行",
		graphRunning: "运行中",
		graphAgent: "代理",
		graphZoomIn: "放大",
		graphZoomOut: "缩小",
		graphFit: "适应画布",
		graphFullscreen: "全屏",
		graphExitFullscreen: "退出全屏",
		graphStackTasks: "其余 {count} 个任务",
		graphStackSessions: "其余 {count} 个执行会话",
		graphClickToExpand: "点击展开",
		graphCollapse: "收起",
		graphExpandedTasks: "共 {count} 个任务",
		graphExpandedSessions: "共 {count} 个执行会话",
		graphExpandedChannels: "共 {count} 个渠道",
		graphHint: "拖动画布平移 · 滚轮或按钮缩放 · 点击节点查看信息",
		graphParent: "父代理",
		graphRoot: "主会话",
		graphLive: "实时",
		graphSessionId: "会话 ID",
		graphWorkspace: "工作区",
		triggerTitle: "触发话题",
		triggerTopicsUnit: "个话题",
		triggerOpenTopic: "查看话题",
		triggerEventCount: "{count} 条触发",
		triggerTopicDetail: "话题详情",
		triggerOpenComment: "查看原评论",
		triggerOpenEvent: "查看来源",
		triggerExpandBody: "展开正文",
		triggerCollapseBody: "收起正文",
		triggerSampleLink: "在新标签页打开来源。",
		triggerBack: "返回触发话题",
		triggerTopicNotFound: "未找到此话题，请返回列表重新选择。",
		triggerTimeline: "触发时间线",
		triggerNewestFirst: "最新在前",
		triggerThreadId: "话题 ID",
		triggerTopicIssue: "Issue",
		triggerTopicPull: "PR / MR",
		triggerTopicChat: "会话话题",
		triggerTopicCi: "分支 CI",
		triggerDescription: "查看渠道收到的事件，以及它们如何进入编排与任务。",
		triggerSummary: "示例接收概况，点击筛选投递状态",
		triggerReceived: "全部接收",
		triggerPending: "待处理",
		triggerDone: "已处理",
		triggerStalled: "投递受阻",
		triggerNotDelivered: "未投递",
		triggerSearch: "搜索内容、话题、发送者或任务编号",
		triggerChannelFilter: "按渠道筛选",
		triggerKindFilter: "按事件类型筛选",
		triggerStatusFilter: "按投递状态筛选",
		triggerAllChannels: "全部渠道",
		triggerAllKinds: "全部事件",
		triggerAllStatuses: "全部状态",
		triggerFeishu: "飞书",
		triggerMentionedOnly: "仅看 @ 提及",
		triggerMentioned: "@ 提及",
		triggerAutomated: "自动事件",
		triggerReset: "清除筛选",
		paginationLabel: "分页",
		paginationPrevious: "上一页",
		paginationNext: "下一页",
		paginationPage: "第 {page} 页",
		triggerKindComment: "评论",
		triggerKindOpen: "新建",
		triggerKindClose: "关闭",
		triggerKindCi: "CI 变化",
		triggerKindPush: "推送",
		triggerResultCount: "显示 {count} / {total} 个话题",
		triggerSampleDay: "示例日期 · 2026-11-14 · UTC+8",
		triggerExpand: "展开",
		triggerCollapse: "收起",
		triggerSourceText: "来源正文",
		triggerExternalText: "外部渠道内容，按原始文本展示。",
		triggerEventId: "事件 ID",
		triggerRef: "来源引用",
		triggerThread: "话题归属",
		triggerTriagePending: "待分诊",
		triggerTriageClaimed: "已归项目",
		triggerTriageIgnored: "已忽略",
		triggerNoProject: "尚未归属项目",
		triggerDelivery: "消息投递",
		triggerProjectAgent: "项目编排",
		triggerUser: "人工",
		triggerReadPending: "已读，等待处理完成",
		triggerQueued: "排队中，尚未读取",
		triggerAttempts: "已尝试 {count} 次",
		triggerSkipIgnored: "话题已忽略，且未重新 @ 提及；本条未投递。",
		triggerSkipMention: "本条未 @ 提及；已记录，但未唤醒代理。",
		triggerNoDelivery: "暂无投递记录，不能据此判断处理结果。",
		triggerLinkedTasks: "关联任务",
		triggerNoTask: "尚未关联任务",
		triggerEmpty: "没有匹配的触发记录",
		triggerEmptyDescription: "试试其他关键词，或清除当前筛选。",
		triggerPreviewNotice: "按话题内任一触发筛选，列表始终展示最新摘要。状态计数按话题去重，多份投递可同时待处理和受阻；受阻投递本身不计入待处理。",
		triggerThreadConsole: "控制台登录回调异常",
		triggerThreadCi: "默认分支检查结果变化",
		triggerThreadChatter: "日常讨论与进度同步",
		triggerTextLogin: "@supermesh 登录测试仍有偶发失败，请结合并发请求检查认证模块的 Token 校验。",
		triggerTextApi: "@supermesh 请校对 API 响应规范，重点确认错误码与分页字段是否一致。",
		triggerTextReview: "@supermesh 重新安装入口已经补齐，请再检查一次远程安装失败后的恢复流程。",
		triggerTextDelivery: "@supermesh 控制台登录回调偶发跳转失败，麻烦排查。",
		triggerTextCi: "main 分支新提交 7e4b2c1 的检查结果发生变化：test 失败，lint 通过。",
		triggerTextUnmentioned: "补充复现信息：连续运行登录用例时，大约每十次会出现一次 401。",
		triggerTextIgnored: "收到，今天先按当前计划推进，其他细节下次讨论。",
		triggerTextOpen: "@supermesh 已创建 PR #81，补充远端一键安装的重新安装入口。",
		triggerErrorSession: "编排会话暂时不可用",
		presetHint: "选择新任务使用的 Agent 预设",
		presetNoDescription: "暂无描述。",
		presetSwitchFailed: "切换 Agent 预设失败：{reason}",
		presetStandardName: "标准模式",
		presetStandardDescription: "处理代码、文件和资料，适合大多数任务。Agent 会按需使用检索、编辑和终端等工具。",
		presetPtcName: "PTC 模式",
		presetPtcDescription: "包含标准模式的所有能力，更适合批量调用工具，并对结果进行筛选、整理、去重、统计或汇总的任务。",
		presetMinimalName: "极简模式",
		presetMinimalDescription: "Agent 使用终端和图片读取工具，并支持上下文压缩，适合测试和对比其基础表现。",
		presetCordisName: "创造模式",
		presetCordisDescription: "用对话定制 DSH：让 Agent 编写插件，添加新功能或界面；也能组合工具和提示词，创建自己的模式。"
	},
	en: {
		panel: "Supermesh",
		title: "Supermesh",
		desc: "Multi-channel collaboration and task orchestration",
		openMainSession: "Open main session",
		mailboxTitle: "Mailbox",
		mailboxNotification: "Notification",
		mailboxNotificationDescription: "This notification triggered this turn.",
		triggerWorkerAgent: "Worker session",
		mailboxPending: "{count} pending",
		mailboxPendingStatus: "Pending",
		mailboxStalled: "Delivery stalled",
		tabsLabel: "Panel sections",
		tabOverview: "Overview",
		tabTickets: "Tasks",
		tabTriggers: "Triggers",
		tabChannels: "Channels",
		tabSettings: "Settings",
		settingDescription: "Manage administrators, project scope, agents, and runtime limits.",
		settingNavigation: "Settings categories",
		settingGeneral: "General",
		settingGeneralDescription: "Configure administrator allowlist, trigger rules, and session archiving.",
		settingAdministrators: "Administrators",
		settingAdministratorsHelp: "Only listed human accounts can start new tasks; leave empty to pause new dispatches.",
		settingAdministratorsAdd: "Add",
		settingAdministratorsPlaceholder: "Username, press Enter",
		settingAdministratorsInvalid: "Enter valid platform usernames (no @, spaces, or URLs); up to 100.",
		settingAdministratorsRemove: "Remove {name}",
		settingInferred: "Unmentioned message policy",
		settingInferredHelp: "How to handle comments or issues that do not @mention the bot.",
		settingInferredOff: "Record only",
		settingInferredOffDesc: "Keep on the trigger timeline without entering the flow",
		settingInferredObserve: "Triage only",
		settingInferredObserveDesc: "Enter triage without creating tickets automatically",
		settingInferredAuto: "Allow tickets",
		settingInferredAutoDesc: "Allow creating tickets and dispatching work",
		settingGeneralSaveFailed: "Could not save general settings. Try again.",
		settingSaveFailed: "Could not save settings. Try again.",
		settingAddRepository: "Add repository",
		settingRemoteUrl: "Git remote URL",
		settingWorkspaceName: "Workspace name",
		settingAddRepositoryHelp: "Enter a GitHub or GitLab remote to clone and create a workspace.",
		settingAddingRepository: "Adding…",
		settingRepositoryCreated: "Repository and workspace created",
		settingRepositoryRefreshFailed: "Repository and workspace created. Refresh failed; use Refresh.",
		settingRepositoryRemoteHelp: "HTTPS and SSH remotes are supported; local paths and embedded credentials are not.",
		settingRepositoryNameHelp: "Defaults to [platform]/[repository]; you can rename it.",
		settingRepositoryAddFailed: "Could not add repository; check the remote and access.",
		settingCancel: "Cancel",
		settingExecution: "Execution & merging",
		settingExecutionDescription: "Control worker concurrency, background timeout, and PR auto-merge.",
		settingDelivery: "Message delivery",
		settingDeliveryDescription: "Control delivery failure limits and exponential retry backoff.",
		settingUnsaved: "Unsaved changes",
		settingProjects: "Projects",
		settingProjectsDescription: "Manage Git workspaces with remotes; enable projects to receive events.",
		settingSelectProject: "Enable project {name}",
		settingOpenSession: "Open session",
		settingOpenRepository: "Open repo",
		settingEnabledCount: "{enabled} / {total} enabled",
		settingCollectionOk: "Collecting normally · {time}",
		settingCollectionFailed: "Collection failed: {reasons} · {time}",
		settingCollectionReasonRepositoryMismatch: "repository ownership check failed",
		settingCollectionReasonInvalidHost: "invalid host URL",
		settingCollectionReasonNotLoggedIn: "token invalid or not signed in",
		settingCollectionReasonForbidden: "permission denied",
		settingCollectionReasonNotFound: "repository missing or not visible",
		settingCollectionReasonRateLimited: "rate limited",
		settingCollectionReasonChannelDisabled: "channel disabled",
		settingCollectionReasonUnknownRepository: "remote repository not recognised",
		settingCollectionReasonAccountMismatch: "bot account mismatch",
		settingCollectionReasonIdentityChanged: "environment identity changed",
		settingCollectionReasonInvalidResponse: "unexpected response",
		settingCollectionReasonRemoteRejected: "request rejected by the remote",
		settingCollectionReasonTransport: "network or transport failure",
		settingRefresh: "Refresh",
		settingSearchProjects: "Search projects or repos",
		settingLastSynced: "Last refreshed",
		settingNoMatchingProjects: "No matching projects",
		settingNoMatchingProjectsHelp: "Try another keyword or clear the search.",
		settingNoProjects: "No Git projects yet",
		settingNoProjectsHelp: "Add a Git workspace with a configured remote, then refresh.",
		settingClearSearch: "Clear search",
		settingAgents: "Agents",
		settingAgentsHelp: "Choose the model and effort for each role, and the DSH preset inherited by workers.",
		settingAgentsLoading: "Loading model catalog…",
		settingAgentsEmpty: "No models available; configure a provider in DSH Settings → Models first.",
		settingAgentsFailed: "Save failed. Try again.",
		settingAgentsMain: "Main orchestrator",
		settingAgentsMainDesc: "Triages cross-project topics and communicates with humans",
		settingAgentsProject: "Project orchestrator",
		settingAgentsProjectDesc: "Manages tickets, worker dispatch, and delivery per repo",
		settingAgentsSupervisor: "Supervisor",
		settingAgentsSupervisorDesc: "Coordinates multi-ticket work and dependencies across repos",
		settingAgentsWorker: "Worker",
		settingAgentsWorkerDesc: "Writes code, runs checks, and opens PRs in an isolated worktree",
		settingAgentsDefault: "DSH default: {model}",
		settingAgentsDefaultUnavailable: "DSH default model unavailable",
		settingAgentsCatalogError: "Model catalog unavailable: {error}",
		settingWorkerPreset: "Inherited preset",
		settingWorkerPresetDefaultTag: "Default",
		settingWorkerPresetDefault: "Use default ({name})",
		settingWorkerPresetDefaultDesc: "Follow the global DSH default preset",
		settingWorkerPresetFailed: "Could not save preset. Try again.",
		settingWorkerPresetBroken: "Failed to load",
		modelProviderAccount: "DeepSeek Account",
		modelTriggerFallback: "Select model",
		modelTriggerLoading: "Loading models…",
		modelTriggerAria: "Select model, current {model}",
		modelTriggerAriaEffort: "Select model, current {model}, reasoning effort {effort}",
		modelMenuAria: "Model and reasoning effort",
		modelMenuModel: "Model",
		modelMenuEffort: "Effort",
		modelEffortDefault: "Default",
		modelStatusLoading: "Refreshing model list…",
		modelSearchPlaceholder: "Search models…",
		modelSearchClear: "Clear search",
		modelSearchEmpty: "No matching models.",
		modelEmpty: "No models available.",
		modelEmptyEfforts: "This model provides no reasoning effort levels.",
		modelRetry: "Reload",
		modelGroupFailed: "{name} failed to load: {message}",
		settingAutoArchiveWorkers: "Auto-archive sessions",
		settingAutoArchiveWorkersHelp: "Archive worker sessions on completion; worktrees follow official cleanup rules.",
		settingAutoMerge: "Auto-merge PRs",
		settingAutoMergeHelp: "Enable platform auto-merge via your default gh account when diff size is within limit.",
		settingMaxWorkers: "Concurrent workers",
		settingMaxWorkersHelp: "Maximum workers running simultaneously; extra tasks queue.",
		settingBackgroundLimit: "Background timeout",
		settingBackgroundLimitHelp: "Stop background work after this limit and return the task to waiting.",
		settingAutoMergeLines: "Max changed lines",
		settingAutoMergeLinesHelp: "Total added and removed lines must stay strictly below this limit.",
		settingDeliveryAttempts: "Max delivery attempts",
		settingDeliveryAttemptsHelp: "Mark delivery as stalled after this many consecutive failures.",
		settingRetryCeiling: "Max retry interval",
		settingRetryCeilingHelp: "Exponential backoff starts at 2 seconds and caps at this interval.",
		settingWorkersUnit: "workers",
		settingMinutesUnit: "min",
		settingLinesUnit: "lines",
		settingAttemptsUnit: "tries",
		settingSecondsUnit: "sec",
		settingRange: "Range {min}–{max}",
		settingDiscard: "Discard",
		settingSave: "Save",
		settingInvalid: "Enter whole numbers within the allowed ranges.",
		settingSaved: "Saved.",
		settingRefreshed: "Projects refreshed.",
		settingProjectSaved: "Project updated.",
		channelDescription: "Connect code hosting and collaboration platforms to receive events and dispatch tasks.",
		channelSingleAccount: "Each channel has one global account shared by all linked projects.",
		channelGithubDescription: "Receive GitHub issues, pull requests, and comments using a dedicated bot account.",
		channelGitlabDescription: "Receive GitLab issues and merge requests from gitlab.com or a self-managed instance.",
		channelFeishuDescription: "Receive collaboration messages and tasks from Feishu.",
		channelConnected: "Connected",
		channelEnabled: "Enabled",
		channelConfigured: "Configured",
		channelEnable: "Enable",
		channelDisable: "Disable",
		channelCancel: "Cancel",
		channelDelete: "Delete",
		channelDeleteTitle: "Delete credentials?",
		channelDeleteDescription: "This will disable the channel. Authorize again to resume receiving messages.",
		channelDeleteConfirm: "Delete credentials",
		channelDeleteFailed: "Could not delete credentials. Please try again.",
		channelDeleting: "Deleting…",
		channelDisabled: "Disabled",
		channelGitlabConfiguredUnsupported: "Configured · Receiving not supported yet",
		channelDisconnected: "Disconnected",
		channelNotConfigured: "Not configured",
		channelUnsupported: "Not supported yet",
		channelConfigure: "Configure channel",
		channelSettings: "Channel settings",
		channelBack: "Back to channels",
		channelMissing: "Select a channel first",
		channelUninstalled: "Channel plugin is not installed or is disabled",
		channelDetailsUnavailable: "Channel details are unavailable. Install and enable its plugin.",
		channelEmpty: "No channel plugins installed",
		channelEmptyDescription: "Install a GitHub, GitLab, or another Supermesh channel plugin to configure its connection here.",
		channelFeishuUnavailable: "Feishu configuration is not available yet. Use GitHub or GitLab for now.",
		channelPreview: "Configuration preview",
		channelUnavailable: "Sign-in and saving are not connected yet. This page does not save configuration, accept real tokens, or change your system CLI login.",
		channelSite: "Service host",
		channelSiteDescription: "GitLab.com and self-managed instances use the same single channel and account.",
		channelHost: "GitLab host",
		channelHostHelp: "Use gitlab.com by default, or enter the root URL of a self-managed host (https:// or plain http://) without a project path.",
		channelHostInvalid: "Enter a valid host URL (https:// or http://) without credentials, project paths, query parameters, or fragments.",
		channelHostInsecure: "Plain HTTP sends tokens and repository content unencrypted; use it only on a trusted internal network.",
		channelAdministratorsMissing: "No administrators configured: @bot mentions and new topics never enter the flow.",
		channelAdministratorsConfigure: "Configure administrators",
		channelLastDropNotAdministrator: "Last dropped message: {actor} is not in the administrator list ({time}).",
		channelAccount: "Channel account",
		channelAccountDescription: "Specify the expected bot identity. The authenticated account must match.",
		channelCommitName: "Git commit name",
		channelCommitEmail: "Git commit email",
		channelCommitHelp: "Commits are attributed by email; the name only affects display. Leave it empty to use the channel account noreply address.",
		channelCommitEmailMismatchTitle: "Commit email belongs to another account",
		channelCommitEmailMismatchDescription: "{email} belongs to another account, so commits are attributed to that person. The channel account noreply address is {suggestion}. Saving continues after you confirm.",
		channelCommitEmailMismatchConfirm: "Save anyway",
		channelLoginMethod: "Sign-in method",
		channelAuthorize: "Authorize",
		channelAuthorizeRecommended: "Recommended",
		channelToken: "Use a token",
		channelAuthorizeDescription: "Complete authorization through GitHub CLI. Sign-in instructions and the device code appear below.",
		channelAuthorizeAction: "Sign in to {name}",
		channelTokenLabel: "Personal Access Token",
		channelTokenPlaceholder: "Enter a Personal Access Token",
		channelTokenDescription: "The server verifies tokens and saves the actual identity and host credentials. Failed verification never marks an account as signed in.",
		channelTokenDisabled: "Token verification is not connected. Do not enter a real token.",
		channelSave: "Verify and save",
		channelGithubAvailability: "Sign in using GitHub CLI or verify a token. Supermesh credentials are isolated from system CLI sign-in.",
		channelGitlabAvailability: "Use GitLab.com or a self-hosted instance, verify the actual account with a token, and receive project events.",
		channelCredentialManaged: "Host credential service",
		channelCredentialSaved: "Saved; tokens are never returned",
		channelCredentialMissing: "Credentials are not configured",
		channelAuthorizeUnavailable: "Browser authorization is not connected. Use a token instead.",
		channelSaveConfiguration: "Save configuration",
		channelSaving: "Saving…",
		channelSaved: "Configuration saved.",
		channelGitlabSaved: "Configuration saved.",
		channelGitlabAuthRejected: "The credential was rejected (401). Check that the token is valid and unexpired, and that the site is correct.",
		channelSaveFailed: "Saving failed. Check the host, account, commit identity and credentials, then retry.",
		channelListenerEnabled: "Enable listening",
		channelGitlabTokenDescription: "Verify the token and actual account against the selected GitLab instance. Host credentials are never returned to the page.",
		graphBackground: "Background",
		graphDeliveryFailed: "Delivery failed",
		ticketStatusQueued: "Queued",
		ticketStatusCancelled: "Cancelled",
		ticketStatusPaused: "Paused",
		ticketPause: "Pause task",
		ticketResume: "Resume task",
		ticketCancel: "Cancel task",
		ticketCancelTitle: "Cancel this task?",
		ticketCancelDescription: "The task stops running and is marked as cancelled; open mails are closed. This cannot be undone.",
		ticketCancelConfirm: "Cancel task",
		ticketCancelling: "Cancelling…",
		ticketCancelDismiss: "Back",
		ticketDurationUnknown: "Duration unavailable",
		graphNotCreated: "Not created",
		graphActive: "Running",
		graphQueued: "Queued",
		graphDone: "Completed",
		graphCancelled: "Cancelled",
		channelAuthPending: "Waiting for authorization",
		channelAuthStarting: "Starting sign-in…",
		channelAuthSucceeded: "Signed in",
		channelAuthFailed: "Sign-in failed. Try again.",
		channelAuthOutput: "Sign-in output",
		channelAuthCode: "Device code",
		channelAuthCopyCode: "Copy code",
		channelAuthCopied: "Copied",
		channelAuthCopyFailed: "Copy failed. Select the device code manually.",
		channelAuthOpenVerification: "Open authorization page",
		channelGithubAuthorizeDescription: "Authorize with GitHub CLI (gh auth login). Sign-in instructions and the device code appear below.",
		channelGitlabAuthorizeDescription: "Sign in to the selected instance using GitLab CLI (glab auth login). Sign-in instructions appear below.",
		channelGithubWorkerIdentity: "GitHub requests resolve channel credentials and clear conflicting inherited tokens. Authorization uses an isolated gh configuration directory.",
		channelGitlabWorkerIdentity: "GitLab requests resolve channel credentials. glab signs in using an isolated configuration directory without replacing system sign-in.",
		channelIdentity: "Credentials and execution environment",
		channelCredentialLocation: "Credential directory",
		channelCredentialProtection: "Tokens and cookies are not stored in the database, browser storage, or ordinary configuration. Only account metadata and sign-in status belong in the database.",
		channelWorkerIdentity: "GitHub requests resolve this channel’s token from host credentials and remove conflicting inherited tokens. System CLI sign-in is not changed.",
		channelSecurityNotice: "This is not a security boundary: the same OS user can bypass the defaults. Use a separate operating-system user for actual isolation.",
		sessionListNotReady: "Session list not ready",
		sessionNotListed: "Session not listed",
		overviewDemo: "Sample data",
		overviewDemoDescription: "UI template. Channels, messages, tasks and orchestration relationships use sample data.",
		overviewChannels: "Listening channels",
		overviewReceived: "Recently received",
		overviewLastDay: "24h",
		overviewTaskSummary: "Task activity",
		overviewMore: "More",
		overviewMoreChannels: "Go to channels",
		overviewMoreActivity: "Go to triggers",
		overviewMoreTasks: "Go to tasks",
		overviewConnected: "Listening",
		overviewDisconnected: "Not connected",
		overviewOtherChannel: "Configure accounts and connections in Channels",
		overviewPerHour: "/h",
		overviewTotalMessages: "Total messages",
		overviewFiltered: "Filtered",
		overviewItems: "messages",
		overviewAdded: "new",
		overviewInProgress: "In progress",
		overviewCompleted: "Completed",
		overviewBlocked: "Blocked",
		overviewTaskChart: "Task status distribution",
		overviewActivityChart: "Messages received over the last 24 hours",
		overviewRecent: "Recent tasks",
		overviewHierarchy: "Agent hierarchy",
		overviewTaskViews: "Overview display",
		overviewTaskRemote: "Remote connection | Support reinstalling with one-click remote setup",
		overviewTaskLogin: "Unstable login tests",
		overviewTaskApi: "Review API response specification",
		overviewStatusReview: "In review",
		overviewStatusRunning: "Running",
		ticketStatusIdle: "Waiting for a trigger",
		overviewStatusIntervention: "Failed",
		overviewSource: "Source",
		overviewDuration: "Duration",
		overviewSleepDuration: "Idle time",
		overviewTriggerRunning: "Trigger running",
		overviewInterventionReason: "Awaiting confirmation of API specification differences",
		overviewOpenDetails: "View details",
		overviewOpenPr: "Open PR",
		overviewOpenSession: "Open session",
		overviewUnavailable: "Live sessions and PRs are not connected yet",
		ticketDetail: "Task details",
		ticketBack: "Back",
		ticketId: "Task ID",
		ticketProject: "Linked project",
		ticketProjectEmpty: "No linked project",
		ticketChannel: "Trigger channel",
		ticketChannelConnected: "Connected",
		ticketExecutionBranch: "Execution branch",
		ticketExecutionDuration: "Execution time",
		ticketWaitDuration: "Waiting time",
		ticketBranchPending: "Not created yet",
		ticketArrivedAgo: "{count}h ago",
		ticketIssues: "Linked issues",
		ticketIssueCount: "{total} total, {open} open",
		ticketIssueOpen: "Open",
		ticketIssueClosed: "Closed",
		ticketIssuesEmpty: "No linked issues",
		ticketIssueToken: "Token validation intermittently returns 401 on concurrent requests",
		ticketIssueArchived: "Missing archived sessions section prevents deleting sessions",
		ticketDependencies: "Dependencies",
		ticketDependenciesEmpty: "No upstream dependencies (not blocked)",
		ticketRelatedTasks: "Related tasks",
		ticketRelatedTasksEmpty: "No child or related tasks",
		ticketSupervisorEmpty: "No dedicated agent assigned. The shared pool allocates resources, analyzes the task, and dispatches it when a task session is created.",
		ticketArrivals: "Arrival history",
		ticketArrivalsEmpty: "No arrivals yet",
		ticketArrivalResearch: "@bot Investigate unstable login tests in read-only mode",
		ticketArrivalLinkedIssue: "Linked a GitHub issue",
		ticketArrivalProject: "Matched a project route",
		ticketArrivalCreated: "Received the trigger message and created the task",
		ticketArrivalPullRequest: "Received a GitHub pull request trigger",
		ticketExpandArrivals: "Show more",
		ticketCollapseArrivals: "Show less",
		ticketResend: "Resend",
		ticketExecutionUnavailable: "This sample task has no execution session to open",
		ticketResendUnavailable: "No execution session was created. Resend will be available when the task service is connected.",
		ticketPrBlocked: "Needs attention",
		ticketPrOpen: "Open",
		ticketPrDraft: "Draft",
		ticketPrMerged: "Merged",
		ticketPrClosed: "Closed",
		ticketNotFound: "Task not found",
		ticketNotFoundDescription: "This task may not be loaded or may have been removed. Return to tasks to continue.",
		ticketTitle: "Tasks",
		ticketListDescription: "View task statuses, sources and execution details.",
		ticketSummary: "Task summary. Select a status to filter.",
		ticketSummaryAll: "All tasks",
		ticketItemsUnit: "tasks",
		ticketSearch: "Search task ID, title, description, project, or PR",
		ticketProjectFilter: "Filter by project",
		ticketAllProjects: "All projects",
		ticketStatusFilter: "Filter by status",
		ticketAllStatuses: "All statuses",
		ticketHasPrOnly: "With PR only",
		ticketResultCount: "Showing {count} / {total} tasks",
		ticketFilteredEmpty: "No matching tasks",
		ticketFilteredEmptyDescription: "Try another search or clear the current filters.",
		graphTitle: "Agent orchestration",
		graphDescription: "Live orchestration across channels, the main orchestrator, project routes, tasks, and execution sessions.",
		overviewTasksEmpty: "No tasks yet",
		overviewTasksEmptyDescription: "Tasks appear here when incoming channel messages are triaged.",
		overviewChannelsEmpty: "No channels yet",
		overviewChannelsEmptyDescription: "Configure accounts and connections on the Channels page.",
		graphChannel: "Channels",
		graphOrchestrator: "Orchestrator",
		graphRoute: "Project route",
		graphTask: "Task",
		graphSession: "Execution session",
		graphWaiting: "Not created yet",
		graphAssociation: "Related",
		graphDependency: "Depends on",
		graphFlow: "Dispatch",
		graphSupervisor: "Supervisor",
		graphSelection: "Selected node",
		graphLoading: "Loading agent relationships",
		graphEmpty: "No agents are running",
		graphEmptyDescription: "The hierarchy will appear automatically when agents start running.",
		graphUnavailable: "Agent list is unavailable",
		graphUnavailableDescription: "Check the session service connection. Sample agents will not replace live data.",
		graphIdle: "Inactive",
		graphRunning: "Running",
		graphAgent: "Agent",
		graphZoomIn: "Zoom in",
		graphZoomOut: "Zoom out",
		graphFit: "Fit to view",
		graphFullscreen: "Fullscreen",
		graphExitFullscreen: "Exit fullscreen",
		graphStackTasks: "+{count} more tasks",
		graphStackSessions: "+{count} more sessions",
		graphClickToExpand: "Click to expand",
		graphCollapse: "Collapse",
		graphExpandedTasks: "{count} tasks",
		graphExpandedSessions: "{count} sessions",
		graphExpandedChannels: "{count} channels",
		graphHint: "Drag to pan · Scroll or use controls to zoom · Select a node for details",
		graphParent: "Parent agent",
		graphRoot: "Main session",
		graphLive: "Live",
		graphSessionId: "Session ID",
		graphWorkspace: "Workspace",
		triggerTitle: "Trigger topics",
		triggerTopicsUnit: "topics",
		triggerOpenTopic: "View topic",
		triggerEventCount: "{count} triggers",
		triggerTopicDetail: "Topic details",
		triggerOpenComment: "View original comment",
		triggerOpenEvent: "View source",
		triggerExpandBody: "Expand body",
		triggerCollapseBody: "Collapse body",
		triggerSampleLink: "Open source in a new tab.",
		triggerBack: "Back to trigger topics",
		triggerTopicNotFound: "Topic not found. Return to the list and select another topic.",
		triggerTimeline: "Trigger timeline",
		triggerNewestFirst: "Newest first",
		triggerThreadId: "Topic ID",
		triggerTopicIssue: "Issue",
		triggerTopicPull: "PR / MR",
		triggerTopicChat: "Conversation",
		triggerTopicCi: "Branch CI",
		triggerDescription: "Explore incoming channel events and their path into orchestration and tasks.",
		triggerSummary: "Sample reception summary. Select a delivery status to filter.",
		triggerReceived: "All received",
		triggerPending: "Pending",
		triggerDone: "Handled",
		triggerStalled: "Delivery stalled",
		triggerNotDelivered: "Not delivered",
		triggerSearch: "Search content, topics, senders, or task IDs",
		triggerChannelFilter: "Filter by channel",
		triggerKindFilter: "Filter by event type",
		triggerStatusFilter: "Filter by delivery status",
		triggerAllChannels: "All channels",
		triggerAllKinds: "All events",
		triggerAllStatuses: "All statuses",
		triggerFeishu: "Feishu",
		triggerMentionedOnly: "Mentions only",
		triggerMentioned: "@ mentioned",
		triggerAutomated: "Automated event",
		triggerReset: "Clear filters",
		paginationLabel: "Pagination",
		paginationPrevious: "Previous",
		paginationNext: "Next",
		paginationPage: "Page {page}",
		triggerKindComment: "Comment",
		triggerKindOpen: "Opened",
		triggerKindClose: "Closed",
		triggerKindCi: "CI change",
		triggerKindPush: "Push",
		triggerResultCount: "Showing {count} / {total} topics",
		triggerSampleDay: "Sample date · 2026-11-14 · UTC+8",
		triggerExpand: "Expand",
		triggerCollapse: "Collapse",
		triggerSourceText: "Source text",
		triggerExternalText: "External channel content, displayed as plain text.",
		triggerEventId: "Event ID",
		triggerRef: "Source reference",
		triggerThread: "Topic ownership",
		triggerTriagePending: "Needs triage",
		triggerTriageClaimed: "Assigned to project",
		triggerTriageIgnored: "Ignored",
		triggerNoProject: "No project assigned",
		triggerDelivery: "Message delivery",
		triggerProjectAgent: "Project orchestrator",
		triggerUser: "Human",
		triggerReadPending: "Read, awaiting completion",
		triggerQueued: "Queued, not read yet",
		triggerAttempts: "{count} attempts",
		triggerSkipIgnored: "Topic ignored and not mentioned again; this event was not delivered.",
		triggerSkipMention: "Not mentioned. Recorded without waking an agent.",
		triggerNoDelivery: "No delivery record. This does not establish the outcome.",
		triggerLinkedTasks: "Linked tasks",
		triggerNoTask: "No linked tasks yet",
		triggerEmpty: "No matching triggers",
		triggerEmptyDescription: "Try another search or clear the current filters.",
		triggerPreviewNotice: "Filters match any trigger in a topic; the list always shows its latest summary. Counts use unique topics and may overlap across deliveries. Stalled deliveries themselves are not pending.",
		triggerThreadConsole: "Console login callback intermittently fails",
		triggerThreadCi: "Default branch check results changed",
		triggerThreadChatter: "Daily discussion and progress updates",
		triggerTextLogin: "@supermesh Login tests still fail intermittently. Check Token validation under concurrent requests.",
		triggerTextApi: "@supermesh Review API response conventions, especially error codes and pagination fields.",
		triggerTextReview: "@supermesh The reinstall entry is ready. Please check recovery after remote installation fails.",
		triggerTextDelivery: "@supermesh The console login callback sometimes fails to redirect. Please investigate.",
		triggerTextCi: "Checks changed for commit 7e4b2c1 on main: test failed, lint passed.",
		triggerTextUnmentioned: "More reproduction details: running login tests repeatedly returns a 401 about once every ten runs.",
		triggerTextIgnored: "Understood. Follow the current plan today and discuss other details next time.",
		triggerTextOpen: "@supermesh PR #81 adds the reinstall entry for one-click remote installation.",
		triggerErrorSession: "Orchestrator session is temporarily unavailable",
		presetHint: "Choose the agent preset for your new task",
		presetNoDescription: "No description.",
		presetSwitchFailed: "Could not switch the agent preset: {reason}",
		presetStandardName: "Standard mode",
		presetStandardDescription: "Work with code, files, and information. Suitable for most tasks, with search, editing, terminal commands, and other tools available as needed.",
		presetPtcName: "PTC mode",
		presetPtcDescription: "Includes all Standard mode capabilities. Better suited to tasks that call tools in batches and then filter, organize, deduplicate, count, or summarize the results.",
		presetMinimalName: "Minimal mode",
		presetMinimalDescription: "The agent uses a terminal and image reading, with context compaction. Useful for testing and comparing its basic performance.",
		presetCordisName: "Creator mode",
		presetCordisDescription: "Customize DSH through conversation. Let the agent write plugins that add features or UI, or combine tools and prompts to create your own mode."
	}
};
// ../../../../node_modules/.pnpm/react-if-lite@0.1.0_react@18.3.1/node_modules/react-if-lite/dist/index.mjs
function wrapper(asChild, props, children) {
	return asChild ? (0, react.createElement)(asChild, props, children) : children;
}
function Case(props) {
	const { cond, children, as, ...rest } = props;
	return wrapper(as, rest, children);
}
function Default(props) {
	const { children, as, ...rest } = props;
	return wrapper(as, rest, children);
}
function Then(props) {
	const { children, as, ...rest } = props;
	return Object.keys(props).includes("cond") ? wrapper(If, props, children) : wrapper(as, rest, children);
}
function If(props) {
	const { then, cond, else: _else, children = props.then, as, ...rest } = props;
	const elements = react.Children.toArray(children);
	const thenChild = elements.find((c) => c.type === Then);
	const elseChild = elements.find((c) => c.type === Else);
	return wrapper(as, rest, thenChild || elseChild ? cond ? thenChild : elseChild : cond ? children : _else);
}
function Else(props) {
	const { children, as, ...rest } = props;
	return Object.keys(props).includes("cond") ? wrapper(If, props, children) : wrapper(as, rest, children);
}
function Switch$3(props) {
	const { as, value, children, ...rest } = props;
	const isUseValue = props.value !== void 0;
	let matchingCase;
	let defaultCase;
	react.Children.forEach(children, (child) => {
		if (!(0, react.isValidElement)(child) || matchingCase) return;
		if (child.type === Case) {
			const cond = child?.props?.cond;
			if (isUseValue ? value === cond : cond) {
				matchingCase = child;
				return;
			}
		}
		if (!defaultCase && child.type === Default) defaultCase = child;
	});
	return wrapper(as, rest, matchingCase ?? defaultCase ?? null);
}
// src/client/hooks/use-dsh-context.ts
function useDshContext() {
	return (0, react.useContext)(PluginContext).ctx;
}
// src/client/hooks/use-store.ts
function useStore(select) {
	return (0, react.useContext)(PluginContext).useStore(select);
}
function useActions() {
	return (0, react.useContext)(PluginContext).actions;
}
// src/client/hooks/use-translation.ts
function useTranslation() {
	const $ = (0, react_compiler_runtime.c)(2);
	const t0 = (0, react.useContext)(PluginContext);
	let t1;
	if ($[0] !== t0.t) {
		t1 = { t: t0.t };
		$[0] = t0.t;
		$[1] = t1;
	} else t1 = $[1];
	return t1;
}
// src/client/components/empty.tsx
function Empty({ title, description, icon, children, compact = false, inline = false, className = "" }) {
	if (inline) return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
		role: "status",
		className: `m-0 text-[13px] leading-5 text-(--dsw-alias-label-secondary) ${className}`,
		children: [
			icon && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				"aria-hidden": "true",
				className: "mr-2 inline-flex align-middle",
				children: icon
			}),
			title,
			description && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "ml-1",
				children: description
			}),
			children
		]
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		role: "status",
		className: `${compact ? "flex min-w-0 flex-col gap-1 text-left text-[13px] leading-5" : "flex min-h-36 flex-col items-center justify-center gap-2 px-5 py-8 text-center"} text-(--dsw-alias-label-tertiary) ${className}`,
		children: [
			icon && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				"aria-hidden": "true",
				className: "mb-1 flex shrink-0 opacity-60",
				children: icon
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: `m-0 text-(--dsw-alias-label-secondary) ${compact ? "text-[13px] leading-5" : "text-sm font-medium"}`,
				children: title
			}),
			description && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: "m-0 max-w-md text-xs leading-5",
				children: description
			}),
			children
		]
	});
}
// src/client/pages/channel/detail/components/header.tsx
function DetailHeader({ name, icon, supported = true, actions }) {
	const { t } = useTranslation();
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
		className: "flex flex-wrap items-center gap-3",
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "flex size-11 items-center justify-center rounded-xl bg-(--dsw-alias-card-fill)",
				children: icon
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "flex flex-col gap-1",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
					className: "m-0 text-base font-medium",
					children: name
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: "m-0 text-xs text-(--dsw-alias-label-secondary)",
					children: t("channelSettings")
				})]
			}),
			!supported && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
				tone: "quiet",
				children: t("channelUnsupported")
			}),
			actions && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "ml-auto flex items-center gap-2",
				children: actions
			})
		]
	});
}
// src/client/pages/channel/detail/components/feishu.tsx
function FeishuDetail() {
	const $ = (0, react_compiler_runtime.c)(19);
	const { t } = useTranslation();
	let t0;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = {
			queryKey: keys.channel,
			queryFn: _temp$30,
			staleTime: 0,
			gcTime: 0,
			refetchOnMount: "always"
		};
		$[0] = t0;
	} else t0 = $[0];
	const { data: channels, error } = (0, _tanstack_react_query.useQuery)(t0);
	let t1;
	if ($[1] !== channels) {
		t1 = channels?.find(_temp2$19)?.name;
		$[1] = channels;
		$[2] = t1;
	} else t1 = $[2];
	const t2 = t1 ?? "飞书";
	let t3;
	if ($[3] === Symbol.for("react.memo_cache_sentinel")) {
		t3 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(FeishuIcon, {
			width: 27,
			height: 27
		});
		$[3] = t3;
	} else t3 = $[3];
	let t4;
	if ($[4] !== t2) {
		t4 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DetailHeader, {
			name: t2,
			icon: t3,
			supported: false
		});
		$[4] = t2;
		$[5] = t4;
	} else t4 = $[5];
	let t5;
	if ($[6] !== error) {
		t5 = error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			className: "m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)",
			children: `渠道列表加载失败：${error.message}`
		});
		$[6] = error;
		$[7] = t5;
	} else t5 = $[7];
	let t6;
	if ($[8] !== t) {
		t6 = t("channelUnsupported");
		$[8] = t;
		$[9] = t6;
	} else t6 = $[9];
	let t7;
	if ($[10] !== t) {
		t7 = t("channelFeishuUnavailable");
		$[10] = t;
		$[11] = t7;
	} else t7 = $[11];
	let t8;
	if ($[12] !== t6 || $[13] !== t7) {
		t8 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Empty, {
			compact: true,
			title: t6,
			description: t7,
			className: "rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-6"
		});
		$[12] = t6;
		$[13] = t7;
		$[14] = t8;
	} else t8 = $[14];
	let t9;
	if ($[15] !== t4 || $[16] !== t5 || $[17] !== t8) {
		t9 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
			t4,
			t5,
			t8
		] });
		$[15] = t4;
		$[16] = t5;
		$[17] = t8;
		$[18] = t9;
	} else t9 = $[18];
	return t9;
}
function _temp2$19(channel) {
	return channel.id === "feishu";
}
function _temp$30() {
	return getApiSupermeshChannel();
}
// src/client/pages/channel/detail/components/admission.tsx
function AdmissionNotice(t0) {
	const $ = (0, react_compiler_runtime.c)(12);
	const { channel } = t0;
	const { t } = useTranslation();
	const { go, setSettingSection } = useActions();
	let t1;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t1 = {
			queryKey: keys.setting,
			queryFn: _temp$29
		};
		$[0] = t1;
	} else t1 = $[0];
	const setting = (0, _tanstack_react_query.useQuery)(t1);
	const empty = setting.data !== void 0 && setting.data.administrators.length === 0;
	const drop = channel?.lastDrop?.reason === "not_administrator" ? channel.lastDrop : null;
	if (!empty && !drop) return null;
	let t2;
	if ($[1] !== empty || $[2] !== go || $[3] !== setSettingSection || $[4] !== t) {
		t2 = empty && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-wrap items-center justify-between gap-2",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				role: "status",
				children: t("channelAdministratorsMissing")
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
				size: "sm",
				variant: "outline",
				onClick: () => {
					setSettingSection("general");
					go("setting");
				},
				children: t("channelAdministratorsConfigure")
			})]
		});
		$[1] = empty;
		$[2] = go;
		$[3] = setSettingSection;
		$[4] = t;
		$[5] = t2;
	} else t2 = $[5];
	let t3;
	if ($[6] !== drop || $[7] !== t) {
		t3 = drop && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			role: "status",
			children: t("channelLastDropNotAdministrator", {
				actor: drop.actor,
				time: new Date(drop.at).toLocaleString()
			})
		});
		$[6] = drop;
		$[7] = t;
		$[8] = t3;
	} else t3 = $[8];
	let t4;
	if ($[9] !== t2 || $[10] !== t3) {
		t4 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "m-0 flex flex-col gap-2 rounded-xl border border-(--dsw-alias-state-error-primary) px-4 py-3 text-xs leading-5 text-(--dsw-alias-state-error-primary)",
			children: [t2, t3]
		});
		$[9] = t2;
		$[10] = t3;
		$[11] = t4;
	} else t4 = $[11];
	return t4;
}
function _temp$29() {
	return getApiSupermeshSetting();
}
// src/client/pages/channel/detail/components/section.tsx
function Section$1(t0) {
	const $ = (0, react_compiler_runtime.c)(10);
	const { title, description, children } = t0;
	let t1;
	if ($[0] !== title) {
		t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
			className: "m-0 text-sm font-medium",
			children: title
		});
		$[0] = title;
		$[1] = t1;
	} else t1 = $[1];
	let t2;
	if ($[2] !== description) {
		t2 = description && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)",
			children: description
		});
		$[2] = description;
		$[3] = t2;
	} else t2 = $[3];
	let t3;
	if ($[4] !== t1 || $[5] !== t2) {
		t3 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
			className: "flex flex-col gap-1.5",
			children: [t1, t2]
		});
		$[4] = t1;
		$[5] = t2;
		$[6] = t3;
	} else t3 = $[6];
	let t4;
	if ($[7] !== children || $[8] !== t3) {
		t4 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
			className: "flex min-w-0 flex-col gap-4 rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-5",
			children: [t3, children]
		});
		$[7] = children;
		$[8] = t3;
		$[9] = t4;
	} else t4 = $[9];
	return t4;
}
// src/client/pages/channel/detail/components/environment.tsx
function Environment(t0) {
	const $ = (0, react_compiler_runtime.c)(31);
	const { description } = t0;
	const { t } = useTranslation();
	let t1;
	if ($[0] !== t) {
		t1 = t("channelIdentity");
		$[0] = t;
		$[1] = t1;
	} else t1 = $[1];
	let t2;
	if ($[2] !== t) {
		t2 = t("channelCredentialLocation");
		$[2] = t;
		$[3] = t2;
	} else t2 = $[3];
	let t3;
	if ($[4] !== t2) {
		t3 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("dt", {
			className: "text-xs text-(--dsw-alias-label-secondary)",
			children: t2
		});
		$[4] = t2;
		$[5] = t3;
	} else t3 = $[5];
	let t4;
	if ($[6] !== t) {
		t4 = t("channelCredentialManaged");
		$[6] = t;
		$[7] = t4;
	} else t4 = $[7];
	let t5;
	if ($[8] !== t4) {
		t5 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("dd", {
			className: "m-0 break-all rounded-lg bg-(--dsw-alias-card-fill) px-3 py-2 font-mono text-xs",
			children: t4
		});
		$[8] = t4;
		$[9] = t5;
	} else t5 = $[9];
	let t6;
	if ($[10] !== t3 || $[11] !== t5) {
		t6 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("dl", {
			className: "m-0 flex flex-col gap-2",
			children: [t3, t5]
		});
		$[10] = t3;
		$[11] = t5;
		$[12] = t6;
	} else t6 = $[12];
	let t7;
	if ($[13] !== t) {
		t7 = t("channelCredentialProtection");
		$[13] = t;
		$[14] = t7;
	} else t7 = $[14];
	let t8;
	if ($[15] !== t7) {
		t8 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)",
			children: t7
		});
		$[15] = t7;
		$[16] = t8;
	} else t8 = $[16];
	let t9;
	if ($[17] !== description) {
		t9 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)",
			children: description
		});
		$[17] = description;
		$[18] = t9;
	} else t9 = $[18];
	let t10;
	if ($[19] !== t1 || $[20] !== t6 || $[21] !== t8 || $[22] !== t9) {
		t10 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Section$1, {
			title: t1,
			children: [
				t6,
				t8,
				t9
			]
		});
		$[19] = t1;
		$[20] = t6;
		$[21] = t8;
		$[22] = t9;
		$[23] = t10;
	} else t10 = $[23];
	let t11;
	if ($[24] !== t) {
		t11 = t("channelSecurityNotice");
		$[24] = t;
		$[25] = t11;
	} else t11 = $[25];
	let t12;
	if ($[26] !== t11) {
		t12 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "m-0 px-1 text-xs leading-5 text-(--dsw-alias-label-tertiary)",
			children: t11
		});
		$[26] = t11;
		$[27] = t12;
	} else t12 = $[27];
	let t13;
	if ($[28] !== t10 || $[29] !== t12) {
		t13 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("aside", {
			className: "flex min-w-0 flex-col gap-4",
			children: [t10, t12]
		});
		$[28] = t10;
		$[29] = t12;
		$[30] = t13;
	} else t13 = $[30];
	return t13;
}
// src/client/pages/channel/detail/components/github.tsx
function GithubDetail() {
	const { t } = useTranslation();
	const client = (0, _tanstack_react_query.useQueryClient)();
	const channels = (0, _tanstack_react_query.useQuery)({
		queryKey: keys.channel,
		queryFn: () => getApiSupermeshChannel(),
		staleTime: 0,
		gcTime: 0,
		refetchOnMount: "always"
	});
	const channel_0 = channels.data?.find((channel) => channel.id === "github");
	const id = (0, react.useId)();
	const savingRequest = (0, react.useRef)(false);
	const deletingRequest = (0, react.useRef)(false);
	const [saving, setSaving] = (0, react.useState)(false);
	const [deletion, setDeletion] = (0, react.useState)(null);
	const [deleteNotice, setDeleteNotice] = (0, react.useState)("");
	const [notice, setNotice] = (0, react.useState)("");
	const [token, setToken] = (0, react.useState)("");
	const [commitName, setCommitName] = (0, react.useState)(null);
	const [commitEmail, setCommitEmail] = (0, react.useState)(null);
	const [confirmingEmail, setConfirmingEmail] = (0, react.useState)(false);
	const suggestion = channel_0?.commitEmailSuggestion ?? "";
	const nameValue = commitName ?? channel_0?.commitName ?? "";
	const emailValue = commitEmail ?? channel_0?.commitEmail ?? suggestion;
	const emailMismatch = Boolean(suggestion) && Boolean(emailValue.trim()) && emailValue.trim().toLowerCase() !== suggestion.toLowerCase();
	const hasCredential = Boolean(channel_0?.hasCredential);
	const identityDirty = nameValue.trim() !== (channel_0?.commitName ?? "").trim() || emailValue.trim() !== (channel_0?.commitEmail ?? "").trim();
	const dirty = token.length > 0 || identityDirty;
	const canSave = (hasCredential || Boolean(token.trim())) && (identityDirty || Boolean(token.trim()));
	const [method, setMethod] = (0, react.useState)("authorize");
	const [authentication, setAuthentication] = (0, react.useState)(null);
	const [authenticating, setAuthenticating] = (0, react.useState)(false);
	const [authNotice, setAuthNotice] = (0, react.useState)("");
	const [copyNotice, setCopyNotice] = (0, react.useState)("");
	const authRequest = (0, react.useRef)(false);
	const authId = (0, react.useRef)(null);
	const lifetime = (0, react.useRef)(new AbortController());
	(0, react.useEffect)(() => {
		const controller = new AbortController();
		lifetime.current = controller;
		return () => controller.abort();
	}, []);
	useAsync(async (onCancel) => {
		if (channels) return;
		const controller_0 = new AbortController();
		onCancel(() => controller_0.abort());
		try {
			await reload();
		} catch {}
	}, void 0);
	async function reload() {
		await client.invalidateQueries({ queryKey: keys.channel });
	}
	const { pause, resume } = useTimeoutPoll(async () => {
		if (!authId.current || lifetime.current.signal.aborted) return;
		try {
			await applyAuthentication(await getApiSupermeshChannelIdAuthenticationAuthenticationId({
				id: "github",
				authenticationId: authId.current
			}, { signal: lifetime.current.signal }));
		} catch {
			failAuthentication();
		}
	}, 1e3, { immediate: false });
	async function applyAuthentication(value) {
		if (lifetime.current.signal.aborted) return;
		if (!value || typeof value.id !== "string" || !value.id || value.channelId !== "github" || typeof value.output !== "string" || ![
			"pending",
			"succeeded",
			"failed"
		].includes(value.status) || authId.current && authId.current !== value.id || value.userCode !== void 0 && typeof value.userCode !== "string" || value.verificationUri !== void 0 && typeof value.verificationUri !== "string") throw new Error("invalid_authentication");
		authId.current = value.id;
		setAuthentication(value);
		if (value.status === "pending") {
			setAuthNotice(t("channelAuthPending"));
			return;
		}
		pause();
		setAuthNotice(t(value.status === "succeeded" ? "channelAuthSucceeded" : "channelAuthFailed"));
		if (value.status === "succeeded") await reload();
		authRequest.current = false;
		setAuthenticating(false);
	}
	function failAuthentication() {
		if (lifetime.current.signal.aborted) return;
		pause();
		authRequest.current = false;
		setAuthenticating(false);
		setAuthNotice(t("channelAuthFailed"));
	}
	const authorize = async () => {
		if (authRequest.current || savingRequest.current) return;
		authRequest.current = true;
		authId.current = null;
		setAuthenticating(true);
		setAuthentication(null);
		setCopyNotice("");
		setAuthNotice(t("channelAuthStarting"));
		try {
			const value_0 = await postApiSupermeshChannelIdAuthentication({ id: "github" }, {}, { signal: lifetime.current.signal });
			await applyAuthentication(value_0);
			if (!lifetime.current.signal.aborted && value_0.status === "pending") resume();
		} catch {
			failAuthentication();
		}
	};
	const copyCode = async () => {
		if (!authentication?.userCode) return;
		try {
			await navigator.clipboard.writeText(authentication.userCode);
			if (!lifetime.current.signal.aborted) setCopyNotice(t("channelAuthCopied"));
		} catch {
			if (!lifetime.current.signal.aborted) setCopyNotice(t("channelAuthCopyFailed"));
		}
	};
	const verification = authentication?.verificationUri && URL.canParse(authentication.verificationUri) ? new URL(authentication.verificationUri) : null;
	const verificationUri = verification?.protocol === "https:" && verification.origin === "https://github.com" && !verification.username && !verification.password ? verification.href : null;
	const cancel = () => {
		setCommitName(null);
		setCommitEmail(null);
		setToken("");
		setNotice("");
		setDeleteNotice("");
		setAuthNotice("");
		setCopyNotice("");
		setAuthentication(null);
		setConfirmingEmail(false);
		authId.current = null;
	};
	const commit = async (toggle) => {
		if (!channel_0 || savingRequest.current || authRequest.current) return;
		savingRequest.current = true;
		setSaving(true);
		setNotice("");
		try {
			if (!("channel" in await putApiSupermeshChannelIdConfiguration({ id: "github" }, toggle ? { enabled: !channel_0.enabled } : {
				commitName: nameValue.trim(),
				commitEmail: emailValue.trim(),
				...token.trim() ? {
					token: token.trim(),
					enabled: hasCredential ? channel_0.enabled : true
				} : {}
			}))) throw new Error("channel_save_failed");
			await reload();
			if (!toggle) cancel();
			setNotice(t("channelSaved"));
		} catch {
			setNotice(t("channelSaveFailed"));
		} finally {
			savingRequest.current = false;
			setSaving(false);
		}
	};
	const save = async (toggle_0 = false) => {
		if (!channel_0 || savingRequest.current || authRequest.current || (toggle_0 ? !hasCredential : !canSave)) return;
		if (!toggle_0 && emailMismatch) {
			setConfirmingEmail(true);
			return;
		}
		await commit(toggle_0);
	};
	const openDelete = () => {
		if (!hasCredential || savingRequest.current || authRequest.current) return;
		savingRequest.current = true;
		setDeletion("confirming");
	};
	const closeDelete = () => {
		if (deletingRequest.current) return;
		savingRequest.current = false;
		setDeletion(null);
	};
	const deleteCredentials = async () => {
		if (deletion !== "confirming" || deletingRequest.current || !hasCredential) return;
		deletingRequest.current = true;
		setDeletion("deleting");
		try {
			const result_0 = await deleteApiSupermeshChannelIdCredential({ id: "github" }, { signal: lifetime.current.signal });
			if (lifetime.current.signal.aborted) return;
			if (!("channel" in result_0)) throw new Error("channel_delete_failed");
			await reload();
			if (lifetime.current.signal.aborted) return;
			cancel();
		} catch {
			if (!lifetime.current.signal.aborted) setDeleteNotice(t("channelDeleteFailed"));
		} finally {
			deletingRequest.current = false;
			savingRequest.current = false;
			if (!lifetime.current.signal.aborted) setDeletion(null);
		}
	};
	const busy = saving || authenticating || deletion !== null;
	const tabs = [{
		value: "authorize",
		label: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "inline-flex items-center gap-1.5",
			children: t("channelAuthorize")
		}),
		id: `${id}-authorize`,
		panelId: `${id}-authorize-panel`
	}, {
		value: "token",
		label: t("channelToken"),
		id: `${id}-token`,
		panelId: `${id}-token-panel`
	}];
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)(DetailHeader, {
			name: channel_0?.name ?? "GitHub",
			icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(GitHubIcon, {
				width: 27,
				height: 27
			}),
			actions: hasCredential && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, { children: t("channelConfigured") }),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
					size: "sm",
					variant: "outline",
					className: "border-(--dsw-alias-state-error-primary) text-(--dsw-alias-state-error-primary)",
					disabled: busy,
					onClick: openDelete,
					children: t("channelDelete")
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
					size: "sm",
					variant: "primary",
					disabled: busy,
					onClick: () => void save(true),
					children: t(channel_0?.enabled ? "channelDisable" : "channelEnable")
				})
			] })
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "m-0 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-4 py-3 text-xs leading-5 text-(--dsw-alias-label-secondary)",
			children: t("channelGithubAvailability")
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)(AdmissionNotice, { channel: channel_0 }),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "m-0 text-xs text-(--dsw-alias-label-secondary)",
			children: t("channelSingleAccount")
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "grid min-w-0 items-start gap-4 @min-[780px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "flex min-w-0 flex-col gap-4",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Section$1, {
					title: t("channelAccount"),
					description: t("channelAccountDescription"),
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "grid gap-3 @min-[540px]:grid-cols-2",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "flex flex-col gap-2",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
									htmlFor: `${id}-commit-name`,
									className: "text-xs font-medium",
									children: t("channelCommitName")
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
									id: `${id}-commit-name`,
									placeholder: "Supermesh Bot",
									value: nameValue,
									onChange: (event) => setCommitName(event.target.value),
									disabled: busy,
									maxLength: 200,
									autoComplete: "off"
								})]
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "flex flex-col gap-2",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
									htmlFor: `${id}-commit-email`,
									className: "text-xs font-medium",
									children: t("channelCommitEmail")
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
									id: `${id}-commit-email`,
									type: "email",
									placeholder: suggestion || "bot@example.com",
									value: emailValue,
									onChange: (event_0) => setCommitEmail(event_0.target.value),
									disabled: busy,
									maxLength: 254,
									autoComplete: "off",
									spellCheck: false,
									"aria-describedby": `${id}-commit-help`
								})]
							})]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							id: `${id}-commit-help`,
							className: "m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)",
							children: t("channelCommitHelp")
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "flex flex-col gap-3 border-t border-(--dsw-alias-border-l3) pt-4",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "max-w-full overflow-x-auto",
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.SegmentedTabs, {
									value: method,
									onChange: setMethod,
									items: tabs,
									label: t("channelLoginMethod"),
									size: "sm",
									className: "w-fit"
								})
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								id: `${id}-${method}-panel`,
								role: "tabpanel",
								"aria-labelledby": `${id}-${method}`,
								tabIndex: 0,
								className: "flex min-w-0 flex-col items-start gap-3 rounded-lg outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--dsw-alias-state-business-primary)",
								children: method === "authorize" ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: "m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)",
										children: t("channelGithubAuthorizeDescription")
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: "flex flex-wrap items-center gap-2",
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
											size: "sm",
											variant: "primary",
											disabled: busy,
											onClick: () => void authorize(),
											children: t("channelAuthorizeAction", { name: "GitHub" })
										}), authNotice && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
											role: "status",
											className: "m-0 text-xs leading-5",
											children: authNotice
										})]
									}),
									authentication?.userCode && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: "flex flex-wrap items-center gap-2 text-xs",
										children: [
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("channelAuthCode") }),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("code", { children: authentication.userCode }),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
												size: "sm",
												variant: "outline",
												onClick: () => void copyCode(),
												children: t("channelAuthCopyCode")
											}),
											copyNotice && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												role: "status",
												children: copyNotice
											})
										]
									}),
									verificationUri && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("a", {
										href: verificationUri,
										target: "_blank",
										rel: "noopener noreferrer",
										className: "text-xs text-(--dsw-alias-state-business-primary) underline",
										children: t("channelAuthOpenVerification")
									}),
									authentication?.output && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("pre", {
										"aria-label": t("channelAuthOutput"),
										className: "m-0 w-full whitespace-pre-wrap break-words rounded-lg bg-(--dsw-alias-card-fill) px-3 py-2 font-mono text-xs leading-5",
										children: authentication.output
									})
								] }) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
										htmlFor: `${id}-token-value`,
										className: "text-xs font-medium",
										children: t("channelTokenLabel")
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
										id: `${id}-token-value`,
										className: "w-full min-w-0",
										type: "password",
										value: token,
										onChange: (event_1) => setToken(event_1.target.value),
										disabled: busy,
										autoComplete: "new-password",
										placeholder: t("channelTokenPlaceholder"),
										"aria-describedby": `${id}-token-help`
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										id: `${id}-token-help`,
										className: "m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)",
										children: t("channelTokenDescription")
									})
								] })
							}, method)]
						}),
						notice && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							role: "status",
							className: "m-0 text-xs leading-5",
							children: notice
						}),
						deleteNotice && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							role: "status",
							className: "m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)",
							children: deleteNotice
						}),
						dirty && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap justify-end gap-2",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
								size: "sm",
								variant: "outline",
								disabled: busy,
								onClick: cancel,
								children: t("channelCancel")
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
								size: "sm",
								variant: "primary",
								disabled: busy || !canSave,
								onClick: () => void save(),
								children: t(saving ? "channelSaving" : "channelSaveConfiguration")
							})]
						})
					]
				})
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Environment, { description: t("channelGithubWorkerIdentity") })]
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Modal, {
			open: confirmingEmail,
			onClose: () => setConfirmingEmail(false),
			title: t("channelCommitEmailMismatchTitle"),
			closeLabel: t("channelCancel"),
			description: t("channelCommitEmailMismatchDescription", {
				email: emailValue.trim(),
				suggestion
			}),
			footer: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
				variant: "outline",
				disabled: saving,
				onClick: () => setConfirmingEmail(false),
				children: t("channelCancel")
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
				variant: "primary",
				disabled: saving,
				onClick: () => {
					setConfirmingEmail(false);
					commit(false);
				},
				children: t("channelCommitEmailMismatchConfirm")
			})] })
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Modal, {
			open: deletion !== null,
			onClose: closeDelete,
			title: t("channelDeleteTitle"),
			closeLabel: t("channelCancel"),
			description: t("channelDeleteDescription"),
			footer: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
				variant: "outline",
				disabled: deletion === "deleting",
				onClick: closeDelete,
				children: t("channelCancel")
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
				variant: "primary",
				className: "border-(--dsw-alias-state-error-primary) text-(--dsw-alias-state-error-primary)",
				disabled: deletion === "deleting",
				onClick: () => void deleteCredentials(),
				children: t(deletion === "deleting" ? "channelDeleting" : "channelDeleteConfirm")
			})] })
		})
	] });
}
// src/client/pages/channel/detail/components/gitlab.tsx
function credentialRejected(error) {
	return error instanceof Error && error.message.includes("channel_auth_failed");
}
function GitlabDetail() {
	const { t } = useTranslation();
	const client = (0, _tanstack_react_query.useQueryClient)();
	const channels = (0, _tanstack_react_query.useQuery)({
		queryKey: keys.channel,
		queryFn: () => getApiSupermeshChannel(),
		staleTime: 0,
		gcTime: 0,
		refetchOnMount: "always"
	});
	const channel_0 = channels.data?.find((channel) => channel.id === "gitlab");
	const id = (0, react.useId)();
	const savingRequest = (0, react.useRef)(false);
	const [saving, setSaving] = (0, react.useState)(false);
	const [deleteConfirming, setDeleteConfirming] = (0, react.useState)(false);
	const [deleting, setDeleting] = (0, react.useState)(false);
	const deleteRequest = (0, react.useRef)(false);
	const [notice, setNotice] = (0, react.useState)("");
	const [token, setToken] = (0, react.useState)("");
	const [commitName, setCommitName] = (0, react.useState)(channel_0?.commitName ?? "");
	const [commitEmail, setCommitEmail] = (0, react.useState)(channel_0?.commitEmail ?? "");
	const [confirmingEmail, setConfirmingEmail] = (0, react.useState)(false);
	const suggestion = channel_0?.commitEmailSuggestion ?? "";
	const emailValue = commitEmail.trim() || suggestion;
	const emailMismatch = Boolean(suggestion) && Boolean(emailValue.trim()) && emailValue.trim().toLowerCase() !== suggestion.toLowerCase();
	const [host, setHost] = (0, react.useState)(channel_0?.host ?? "https://gitlab.com");
	const [hostInvalid, setHostInvalid] = (0, react.useState)(false);
	const lifetime = (0, react.useRef)(new AbortController());
	(0, react.useEffect)(() => {
		const controller = new AbortController();
		lifetime.current = controller;
		return () => controller.abort();
	}, []);
	useAsync(async (onCancel) => {
		if (channels) return;
		const controller_0 = new AbortController();
		onCancel(() => controller_0.abort());
		try {
			await reload(controller_0.signal);
		} catch {}
	}, void 0);
	async function reload(signal) {
		const value = await getApiSupermeshChannel(signal ? { signal } : void 0);
		if (signal?.aborted) return null;
		if (!Array.isArray(value)) throw new Error("channel_reload_failed");
		client.setQueryData(keys.channel, value);
		return value;
	}
	async function reloadSaved(signal_0) {
		const saved = (await reload(signal_0))?.find((channel_1) => channel_1.id === "gitlab");
		if (!saved) throw new Error("channel_reload_failed");
		return saved;
	}
	const commit = async () => {
		if (savingRequest.current) return;
		savingRequest.current = true;
		setSaving(true);
		setNotice("");
		try {
			const result = await putApiSupermeshChannelIdConfiguration({ id: "gitlab" }, {
				host: host.trim(),
				...token.trim() && !channel_0?.hasCredential ? { enabled: true } : {},
				commitName: commitName.trim(),
				commitEmail: emailValue.trim(),
				...token.trim() ? { token: token.trim() } : {}
			}, { signal: lifetime.current.signal });
			if (lifetime.current.signal.aborted) return;
			if (!("channel" in result)) throw new Error("channel_save_failed");
			const saved_0 = await reloadSaved(lifetime.current.signal);
			if (lifetime.current.signal.aborted) return;
			reset(saved_0);
			setNotice(t("channelGitlabSaved"));
		} catch (error) {
			if (!lifetime.current.signal.aborted) setNotice(t(credentialRejected(error) ? "channelGitlabAuthRejected" : "channelSaveFailed"));
		} finally {
			savingRequest.current = false;
			if (!lifetime.current.signal.aborted) setSaving(false);
		}
	};
	const save = async () => {
		if (savingRequest.current) return;
		if (!validateHost()) return;
		if (emailMismatch) {
			setConfirmingEmail(true);
			return;
		}
		await commit();
	};
	function reset(saved_1 = channel_0) {
		setHost(saved_1?.host ?? "https://gitlab.com");
		setCommitName(saved_1?.commitName ?? "");
		setCommitEmail(saved_1?.commitEmail ?? "");
		setToken("");
		setHostInvalid(false);
		setNotice("");
		setConfirmingEmail(false);
	}
	const toggle = async () => {
		if (!channel_0?.hasCredential || savingRequest.current) return;
		savingRequest.current = true;
		setSaving(true);
		setNotice("");
		try {
			const result_0 = await putApiSupermeshChannelIdConfiguration({ id: "gitlab" }, { enabled: !channel_0.enabled }, { signal: lifetime.current.signal });
			if (lifetime.current.signal.aborted) return;
			if (!("channel" in result_0)) throw new Error("channel_save_failed");
			await reload(lifetime.current.signal);
		} catch {
			if (!lifetime.current.signal.aborted) setNotice(t("channelSaveFailed"));
		} finally {
			savingRequest.current = false;
			if (!lifetime.current.signal.aborted) setSaving(false);
		}
	};
	function openDelete() {
		if (!channel_0?.hasCredential || savingRequest.current) return;
		savingRequest.current = true;
		setDeleteConfirming(true);
	}
	function closeDelete() {
		if (deleteRequest.current) return;
		savingRequest.current = false;
		setDeleteConfirming(false);
	}
	const deleteCredential = async () => {
		if (!deleteConfirming || deleteRequest.current) return;
		deleteRequest.current = true;
		setDeleting(true);
		setNotice("");
		try {
			const result_1 = await deleteApiSupermeshChannelIdCredential({ id: "gitlab" }, { signal: lifetime.current.signal });
			if (lifetime.current.signal.aborted) return;
			if (!("channel" in result_1)) throw new Error("channel_delete_failed");
			const saved_2 = await reloadSaved(lifetime.current.signal);
			if (lifetime.current.signal.aborted) return;
			reset(saved_2);
		} catch {
			if (!lifetime.current.signal.aborted) setNotice(t("channelDeleteFailed"));
		} finally {
			deleteRequest.current = false;
			savingRequest.current = false;
			if (!lifetime.current.signal.aborted) {
				setDeleting(false);
				setDeleteConfirming(false);
			}
		}
	};
	function normalizeHost(value_0) {
		return URL.canParse(value_0.trim()) ? new URL(value_0.trim()).href : value_0.trim();
	}
	const dirty = normalizeHost(host) !== normalizeHost(channel_0?.host ?? "https://gitlab.com") || commitName.trim() !== (channel_0?.commitName ?? "").trim() || commitEmail.trim() !== (channel_0?.commitEmail ?? "").trim() || Boolean(token.trim());
	function validateHost() {
		const url = URL.canParse(host.trim()) ? new URL(host.trim()) : null;
		const valid = Boolean(url && (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password && !url.search && !url.hash && url.pathname === "/");
		setHostInvalid(!valid);
		return valid;
	}
	const hostInsecure = URL.canParse(host.trim()) && new URL(host.trim()).protocol === "http:";
	const busy = saving || deleteConfirming;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)(DetailHeader, {
			name: channel_0?.name ?? "GitLab",
			icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(GitLabIcon, {
				width: 27,
				height: 27
			}),
			actions: channel_0?.hasCredential && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, { children: t("channelConfigured") }),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
					size: "sm",
					variant: "outline",
					className: "[--dsh-button-outline-color:var(--dsw-alias-state-error-primary)] text-(--dsw-alias-state-error-primary)!",
					disabled: busy,
					onClick: openDelete,
					children: t("channelDelete")
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
					size: "sm",
					variant: "primary",
					disabled: busy,
					onClick: () => void toggle(),
					children: t(channel_0.enabled ? "channelDisable" : "channelEnable")
				})
			] })
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Modal, {
			open: confirmingEmail,
			onClose: () => setConfirmingEmail(false),
			title: t("channelCommitEmailMismatchTitle"),
			closeLabel: t("channelCancel"),
			description: t("channelCommitEmailMismatchDescription", {
				email: emailValue.trim(),
				suggestion
			}),
			footer: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
				variant: "outline",
				disabled: saving,
				onClick: () => setConfirmingEmail(false),
				children: t("channelCancel")
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
				variant: "primary",
				disabled: saving,
				onClick: () => {
					setConfirmingEmail(false);
					commit();
				},
				children: t("channelCommitEmailMismatchConfirm")
			})] })
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Modal, {
			open: deleteConfirming,
			onClose: closeDelete,
			title: t("channelDeleteTitle"),
			closeLabel: t("channelCancel"),
			description: t("channelDeleteDescription"),
			footer: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
				variant: "outline",
				disabled: deleting,
				onClick: closeDelete,
				"data-modal-autofocus": true,
				children: t("channelCancel")
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
				variant: "outline",
				className: "[--dsh-button-outline-color:var(--dsw-alias-state-error-primary)] text-(--dsw-alias-state-error-primary)!",
				disabled: deleting,
				onClick: () => void deleteCredential(),
				children: t(deleting ? "channelDeleting" : "channelDeleteConfirm")
			})] })
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "m-0 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-4 py-3 text-xs leading-5 text-(--dsw-alias-label-secondary)",
			children: t("channelGitlabAvailability")
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)(AdmissionNotice, { channel: channel_0 }),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "m-0 text-xs text-(--dsw-alias-label-secondary)",
			children: t("channelSingleAccount")
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "grid min-w-0 items-start gap-4 @min-[780px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "flex min-w-0 flex-col gap-4",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Section$1, {
					title: t("channelSite"),
					description: t("channelSiteDescription"),
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "flex flex-col gap-2",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
								htmlFor: `${id}-host`,
								className: "text-xs font-medium",
								children: t("channelHost")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
								id: `${id}-host`,
								type: "url",
								value: host,
								disabled: busy,
								onChange: (event) => {
									setHost(event.target.value);
									setHostInvalid(false);
								},
								onBlur: validateHost,
								spellCheck: false,
								autoComplete: "url",
								"aria-invalid": hostInvalid,
								"aria-describedby": `${id}-host-help${hostInsecure ? ` ${id}-host-warning` : ""}${hostInvalid ? ` ${id}-host-error` : ""}`
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								id: `${id}-host-help`,
								className: "m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)",
								children: t("channelHostHelp")
							}),
							hostInsecure && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								id: `${id}-host-warning`,
								role: "status",
								className: "m-0 rounded-lg border border-(--dsw-alias-state-error-primary) px-3 py-2 text-xs leading-5 text-(--dsw-alias-state-error-primary)",
								children: t("channelHostInsecure")
							}),
							hostInvalid && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								id: `${id}-host-error`,
								role: "alert",
								className: "m-0 text-xs text-(--dsw-alias-state-error-primary)",
								children: t("channelHostInvalid")
							})
						]
					})
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Section$1, {
					title: t("channelAccount"),
					description: t("channelAccountDescription"),
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "grid gap-3 @min-[540px]:grid-cols-2",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "flex flex-col gap-2",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
									htmlFor: `${id}-commit-name`,
									className: "text-xs font-medium",
									children: t("channelCommitName")
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
									id: `${id}-commit-name`,
									placeholder: "Supermesh Bot",
									value: commitName,
									onChange: (event_0) => setCommitName(event_0.target.value),
									disabled: busy,
									maxLength: 200,
									autoComplete: "off"
								})]
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "flex flex-col gap-2",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
									htmlFor: `${id}-commit-email`,
									className: "text-xs font-medium",
									children: t("channelCommitEmail")
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
									id: `${id}-commit-email`,
									type: "email",
									placeholder: suggestion || "bot@example.com",
									value: emailValue,
									onChange: (event_1) => setCommitEmail(event_1.target.value),
									disabled: busy,
									maxLength: 254,
									autoComplete: "off",
									spellCheck: false,
									"aria-describedby": `${id}-commit-help`
								})]
							})]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							id: `${id}-commit-help`,
							className: "m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)",
							children: t("channelCommitHelp")
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "flex flex-col gap-3 border-t border-(--dsw-alias-border-l3) pt-4",
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
									htmlFor: `${id}-token-value`,
									className: "text-xs font-medium",
									children: t("channelTokenLabel")
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
									id: `${id}-token-value`,
									className: "w-full min-w-0",
									type: "password",
									value: token,
									onChange: (event_2) => setToken(event_2.target.value),
									disabled: busy,
									autoComplete: "new-password",
									placeholder: t("channelTokenPlaceholder"),
									"aria-describedby": `${id}-token-help`
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									id: `${id}-token-help`,
									className: "m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)",
									children: t("channelGitlabTokenDescription")
								})
							]
						}),
						dirty && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap justify-end gap-2",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
								size: "sm",
								variant: "outline",
								disabled: busy,
								onClick: () => reset(),
								children: t("channelCancel")
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
								size: "sm",
								variant: "primary",
								disabled: busy,
								onClick: () => void save(),
								children: t(saving ? "channelSaving" : "channelSaveConfiguration")
							})]
						}),
						notice && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							role: "status",
							className: "m-0 text-xs leading-5",
							children: notice
						})
					]
				})]
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Environment, { description: t("channelGitlabWorkerIdentity") })]
		})
	] });
}
// src/client/pages/channel/detail/page.tsx
function ChannelDetail() {
	const $ = (0, react_compiler_runtime.c)(21);
	const { t } = useTranslation();
	const { go } = useActions();
	const kind = useStore(_temp$28);
	let t0;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ArrowLeftIcon, {
			width: 16,
			height: 16
		});
		$[0] = t0;
	} else t0 = $[0];
	let t1;
	if ($[1] !== go) {
		t1 = () => go("channel");
		$[1] = go;
		$[2] = t1;
	} else t1 = $[2];
	let t2;
	if ($[3] !== t) {
		t2 = t("channelBack");
		$[3] = t;
		$[4] = t2;
	} else t2 = $[4];
	let t3;
	if ($[5] !== t1 || $[6] !== t2) {
		t3 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
			size: "sm",
			variant: "ghost",
			icon: t0,
			onClick: t1,
			children: t2
		}) });
		$[5] = t1;
		$[6] = t2;
		$[7] = t3;
	} else t3 = $[7];
	let t4;
	if ($[8] === Symbol.for("react.memo_cache_sentinel")) {
		t4 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Case, {
			cond: "github",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(GithubDetail, {})
		});
		$[8] = t4;
	} else t4 = $[8];
	let t5;
	if ($[9] === Symbol.for("react.memo_cache_sentinel")) {
		t5 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Case, {
			cond: "gitlab",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(GitlabDetail, {})
		});
		$[9] = t5;
	} else t5 = $[9];
	let t6;
	if ($[10] === Symbol.for("react.memo_cache_sentinel")) {
		t6 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Case, {
			cond: "feishu",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(FeishuDetail, {})
		});
		$[10] = t6;
	} else t6 = $[10];
	let t7;
	if ($[11] !== t) {
		t7 = t("channelMissing");
		$[11] = t;
		$[12] = t7;
	} else t7 = $[12];
	let t8;
	if ($[13] !== t7) {
		t8 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Case, {
			cond: null,
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Empty, {
				compact: true,
				title: t7
			})
		});
		$[13] = t7;
		$[14] = t8;
	} else t8 = $[14];
	let t9;
	if ($[15] !== kind || $[16] !== t8) {
		t9 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Switch$3, {
			value: kind,
			children: [
				t4,
				t5,
				t6,
				t8
			]
		});
		$[15] = kind;
		$[16] = t8;
		$[17] = t9;
	} else t9 = $[17];
	let t10;
	if ($[18] !== t3 || $[19] !== t9) {
		t10 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
			className: "@container flex min-w-0 flex-col gap-5 pb-10",
			children: [t3, t9]
		});
		$[18] = t3;
		$[19] = t9;
		$[20] = t10;
	} else t10 = $[20];
	return t10;
}
function _temp$28(state) {
	return state.channel.selected;
}
// src/client/pages/channel/components/card.tsx
function Card(t0) {
	const $ = (0, react_compiler_runtime.c)(60);
	const { kind } = t0;
	const { t } = useTranslation();
	const { openChannel } = useActions();
	let t1;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t1 = {
			queryKey: keys.channel,
			queryFn: _temp$27
		};
		$[0] = t1;
	} else t1 = $[0];
	const { data: channels, error, isLoading } = (0, _tanstack_react_query.useQuery)(t1);
	let t2;
	if ($[1] !== channels || $[2] !== kind) {
		t2 = channels?.find((channel) => channel.id === kind);
		$[1] = channels;
		$[2] = kind;
		$[3] = t2;
	} else t2 = $[3];
	const channel_0 = t2;
	const connected = channel_0?.status === "online";
	const configured = channel_0?.configured ?? Boolean(channel_0?.accounts.length);
	const t3 = kind === "feishu" ? "channelUnsupported" : !configured ? "channelNotConfigured" : channel_0?.supported === false || channel_0?.status === "unsupported" ? "channelUnsupported" : connected ? "channelConnected" : channel_0?.status === "disabled" ? "channelDisabled" : "overviewDisconnected";
	let t4;
	if ($[4] !== t || $[5] !== t3) {
		t4 = t(t3);
		$[4] = t;
		$[5] = t3;
		$[6] = t4;
	} else t4 = $[6];
	const status = t4;
	let t5;
	if ($[7] !== channel_0?.name || $[8] !== kind) {
		t5 = channel_0?.name ?? {
			github: "GitHub",
			feishu: "飞书",
			gitlab: "GitLab"
		}[kind];
		$[7] = channel_0?.name;
		$[8] = kind;
		$[9] = t5;
	} else t5 = $[9];
	const name = t5;
	let t6;
	if ($[10] === Symbol.for("react.memo_cache_sentinel")) {
		t6 = {
			github: GitHubIcon,
			gitlab: GitLabIcon,
			feishu: FeishuIcon
		};
		$[10] = t6;
	} else t6 = $[10];
	const Icon = t6[kind];
	let t10;
	let t11;
	let t12;
	let t13;
	let t14;
	let t15;
	let t7;
	let t8;
	let t9;
	if ($[11] !== Icon || $[12] !== isLoading || $[13] !== kind || $[14] !== name || $[15] !== openChannel || $[16] !== status || $[17] !== t) {
		const description = {
			github: "channelGithubDescription",
			gitlab: "channelGitlabDescription",
			feishu: "channelFeishuDescription"
		};
		t11 = "button";
		if ($[27] !== kind || $[28] !== openChannel) {
			t12 = () => openChannel(kind);
			$[27] = kind;
			$[28] = openChannel;
			$[29] = t12;
		} else t12 = $[29];
		let t16;
		if ($[30] !== t) {
			t16 = t("channelSettings");
			$[30] = t;
			$[31] = t16;
		} else t16 = $[31];
		t13 = `${name} · ${t16}`;
		t14 = "group flex min-h-48 min-w-0 cursor-pointer flex-col gap-4 rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-5 text-left font-[inherit] outline-none transition-colors hover:border-(--dsw-alias-border-l1) hover:bg-(--dsw-alias-card-fill) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--dsw-alias-state-business-primary)";
		let t17;
		if ($[32] !== Icon) {
			t17 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "flex size-11 items-center justify-center rounded-xl bg-(--dsw-alias-card-fill)",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Icon, {
					width: 27,
					height: 27
				})
			});
			$[32] = Icon;
			$[33] = t17;
		} else t17 = $[33];
		const t18 = isLoading ? "加载中…" : status;
		let t19;
		if ($[34] !== t18) {
			t19 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
				tone: "quiet",
				children: t18
			});
			$[34] = t18;
			$[35] = t19;
		} else t19 = $[35];
		if ($[36] !== t17 || $[37] !== t19) {
			t15 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				className: "flex w-full items-center justify-between gap-3",
				children: [t17, t19]
			});
			$[36] = t17;
			$[37] = t19;
			$[38] = t15;
		} else t15 = $[38];
		t9 = "flex min-w-0 flex-col gap-1.5";
		if ($[39] !== name) {
			t10 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "text-sm font-medium text-(--dsw-alias-label-primary)",
				children: name
			});
			$[39] = name;
			$[40] = t10;
		} else t10 = $[40];
		t7 = "text-xs leading-5 text-(--dsw-alias-label-secondary)";
		t8 = t(description[kind]);
		$[11] = Icon;
		$[12] = isLoading;
		$[13] = kind;
		$[14] = name;
		$[15] = openChannel;
		$[16] = status;
		$[17] = t;
		$[18] = t10;
		$[19] = t11;
		$[20] = t12;
		$[21] = t13;
		$[22] = t14;
		$[23] = t15;
		$[24] = t7;
		$[25] = t8;
		$[26] = t9;
	} else {
		t10 = $[18];
		t11 = $[19];
		t12 = $[20];
		t13 = $[21];
		t14 = $[22];
		t15 = $[23];
		t7 = $[24];
		t8 = $[25];
		t9 = $[26];
	}
	let t16;
	if ($[41] !== t7 || $[42] !== t8) {
		t16 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: t7,
			children: t8
		});
		$[41] = t7;
		$[42] = t8;
		$[43] = t16;
	} else t16 = $[43];
	let t17;
	if ($[44] !== t10 || $[45] !== t16 || $[46] !== t9) {
		t17 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
			className: t9,
			children: [t10, t16]
		});
		$[44] = t10;
		$[45] = t16;
		$[46] = t9;
		$[47] = t17;
	} else t17 = $[47];
	let t18;
	if ($[48] !== error || $[49] !== kind || $[50] !== t) {
		t18 = error ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			role: "alert",
			className: "mt-auto text-xs leading-5 text-(--dsw-alias-state-error-primary)",
			children: `渠道列表加载失败：${error.message}`
		}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "mt-auto text-xs text-(--dsw-alias-state-business-primary) underline-offset-4 group-hover:underline",
			children: t(kind === "feishu" ? "channelUnsupported" : "channelConfigure")
		});
		$[48] = error;
		$[49] = kind;
		$[50] = t;
		$[51] = t18;
	} else t18 = $[51];
	let t19;
	if ($[52] !== t11 || $[53] !== t12 || $[54] !== t13 || $[55] !== t14 || $[56] !== t15 || $[57] !== t17 || $[58] !== t18) {
		t19 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
			type: t11,
			onClick: t12,
			"aria-label": t13,
			className: t14,
			children: [
				t15,
				t17,
				t18
			]
		});
		$[52] = t11;
		$[53] = t12;
		$[54] = t13;
		$[55] = t14;
		$[56] = t15;
		$[57] = t17;
		$[58] = t18;
		$[59] = t19;
	} else t19 = $[59];
	return t19;
}
function _temp$27() {
	return getApiSupermeshChannel();
}
// src/client/pages/channel/page.tsx
function Channel() {
	const $ = (0, react_compiler_runtime.c)(19);
	const { t } = useTranslation();
	let t0;
	if ($[0] !== t) {
		t0 = t("tabChannels");
		$[0] = t;
		$[1] = t0;
	} else t0 = $[1];
	let t1;
	if ($[2] !== t0) {
		t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
			className: "m-0 text-base font-medium",
			children: t0
		});
		$[2] = t0;
		$[3] = t1;
	} else t1 = $[3];
	let t2;
	if ($[4] !== t) {
		t2 = t("channelDescription");
		$[4] = t;
		$[5] = t2;
	} else t2 = $[5];
	let t3;
	if ($[6] !== t2) {
		t3 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "m-0 text-[13px] leading-5 text-(--dsw-alias-label-secondary)",
			children: t2
		});
		$[6] = t2;
		$[7] = t3;
	} else t3 = $[7];
	let t4;
	if ($[8] !== t1 || $[9] !== t3) {
		t4 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
			className: "flex flex-col gap-1.5",
			children: [t1, t3]
		});
		$[8] = t1;
		$[9] = t3;
		$[10] = t4;
	} else t4 = $[10];
	let t5;
	if ($[11] === Symbol.for("react.memo_cache_sentinel")) {
		t5 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "grid gap-4 @min-[500px]:grid-cols-2 @min-[840px]:grid-cols-3",
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Card, { kind: "github" }),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Card, { kind: "gitlab" }),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Card, { kind: "feishu" })
			]
		});
		$[11] = t5;
	} else t5 = $[11];
	let t6;
	if ($[12] !== t) {
		t6 = t("channelSingleAccount");
		$[12] = t;
		$[13] = t6;
	} else t6 = $[13];
	let t7;
	if ($[14] !== t6) {
		t7 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "m-0 text-xs leading-5 text-(--dsw-alias-label-tertiary)",
			children: t6
		});
		$[14] = t6;
		$[15] = t7;
	} else t7 = $[15];
	let t8;
	if ($[16] !== t4 || $[17] !== t7) {
		t8 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
			className: "@container flex flex-col gap-5 pb-10",
			children: [
				t4,
				t5,
				t7
			]
		});
		$[16] = t4;
		$[17] = t7;
		$[18] = t8;
	} else t8 = $[18];
	return t8;
}
// src/client/pages/overview/components/activity-chart.tsx
function ActivityChart(t0) {
	const $ = (0, react_compiler_runtime.c)(17);
	const { triggers: source } = t0;
	const t1 = (0, react.useId)();
	let t2;
	if ($[0] !== t1) {
		t2 = t1.replaceAll(":", "");
		$[0] = t1;
		$[1] = t2;
	} else t2 = $[1];
	const id = t2;
	const now = Date.now();
	let t3;
	if ($[2] !== source) {
		let t4;
		if ($[4] === Symbol.for("react.memo_cache_sentinel")) {
			t4 = (trigger) => Date.parse(trigger.at) >= now - 864e5 && Date.parse(trigger.at) <= now;
			$[4] = t4;
		} else t4 = $[4];
		const triggers = source.filter(t4);
		t3 = Array.from({ length: 24 }, (_, index) => {
			const end = now - (23 - index) * 36e5;
			const start = end - 36e5;
			return {
				time: new Date(end).toISOString(),
				messages: triggers.filter((trigger_0) => Date.parse(trigger_0.at) >= start && (index === 23 ? Date.parse(trigger_0.at) <= end : Date.parse(trigger_0.at) < end)).length
			};
		});
		$[2] = source;
		$[3] = t3;
	} else t3 = $[3];
	const activity = t3;
	let t4;
	if ($[5] === Symbol.for("react.memo_cache_sentinel")) {
		t4 = { maskImage: "linear-gradient(to right, transparent 5%, black 70%)" };
		$[5] = t4;
	} else t4 = $[5];
	let t5;
	if ($[6] === Symbol.for("react.memo_cache_sentinel")) {
		t5 = {
			top: 8,
			right: 0,
			bottom: 0,
			left: 0
		};
		$[6] = t5;
	} else t5 = $[6];
	let t6;
	let t7;
	if ($[7] === Symbol.for("react.memo_cache_sentinel")) {
		t6 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("stop", {
			offset: "0%",
			stopColor: "var(--dsw-alias-state-business-primary)",
			stopOpacity: .2
		});
		t7 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("stop", {
			offset: "100%",
			stopColor: "var(--dsw-alias-state-business-primary)",
			stopOpacity: .02
		});
		$[7] = t6;
		$[8] = t7;
	} else {
		t6 = $[7];
		t7 = $[8];
	}
	let t8;
	if ($[9] !== id) {
		t8 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("defs", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("linearGradient", {
			id,
			x1: "0",
			y1: "0",
			x2: "0",
			y2: "1",
			children: [t6, t7]
		}) });
		$[9] = id;
		$[10] = t8;
	} else t8 = $[10];
	const t9 = `url(#${id})`;
	let t10;
	if ($[11] !== t9) {
		t10 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(recharts.Area, {
			type: "monotone",
			dataKey: "messages",
			stroke: "var(--dsw-alias-state-business-primary)",
			strokeWidth: 1.8,
			fill: t9,
			isAnimationActive: false
		});
		$[11] = t9;
		$[12] = t10;
	} else t10 = $[12];
	let t11;
	if ($[13] !== activity || $[14] !== t10 || $[15] !== t8) {
		t11 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "pointer-events-none absolute inset-x-0 bottom-0 h-37 opacity-60",
			"aria-hidden": "true",
			style: t4,
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(recharts.ResponsiveContainer, {
				width: "100%",
				height: "100%",
				minWidth: 0,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(recharts.AreaChart, {
					data: activity,
					margin: t5,
					accessibilityLayer: false,
					children: [t8, t10]
				})
			})
		});
		$[13] = activity;
		$[14] = t10;
		$[15] = t8;
		$[16] = t11;
	} else t11 = $[16];
	return t11;
}
// src/client/pages/overview/components/summary-card.tsx
function SummaryCard(t0) {
	const $ = (0, react_compiler_runtime.c)(23);
	const { title, meta, icon, actionLabel, onMore, children, background } = t0;
	const { t } = useTranslation();
	let t1;
	if ($[0] !== title) {
		t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: title });
		$[0] = title;
		$[1] = t1;
	} else t1 = $[1];
	let t2;
	if ($[2] !== meta) {
		t2 = meta && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "shrink-0 text-xs font-normal text-(--dsw-alias-label-tertiary)",
			children: meta
		});
		$[2] = meta;
		$[3] = t2;
	} else t2 = $[3];
	let t3;
	if ($[4] !== icon || $[5] !== t1 || $[6] !== t2) {
		t3 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("h2", {
			className: "flex min-w-0 items-center gap-2 text-[13px] leading-5 font-medium",
			children: [
				icon,
				t1,
				t2
			]
		});
		$[4] = icon;
		$[5] = t1;
		$[6] = t2;
		$[7] = t3;
	} else t3 = $[7];
	let t4;
	if ($[8] !== t) {
		t4 = t("overviewMore");
		$[8] = t;
		$[9] = t4;
	} else t4 = $[9];
	let t5;
	if ($[10] !== actionLabel || $[11] !== onMore || $[12] !== t4) {
		t5 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
			size: "sm",
			variant: "ghost",
			"aria-label": actionLabel,
			onClick: onMore,
			className: "shrink-0 text-xs! text-(--dsw-alias-label-tertiary)!",
			children: t4
		});
		$[10] = actionLabel;
		$[11] = onMore;
		$[12] = t4;
		$[13] = t5;
	} else t5 = $[13];
	let t6;
	if ($[14] !== t3 || $[15] !== t5) {
		t6 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
			className: "relative z-10 flex items-center justify-between gap-2",
			children: [t3, t5]
		});
		$[14] = t3;
		$[15] = t5;
		$[16] = t6;
	} else t6 = $[16];
	let t7;
	if ($[17] !== children) {
		t7 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "relative z-10 flex min-h-0 flex-1 flex-col",
			children
		});
		$[17] = children;
		$[18] = t7;
	} else t7 = $[18];
	let t8;
	if ($[19] !== background || $[20] !== t6 || $[21] !== t7) {
		t8 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
			className: "relative isolate flex min-w-0 flex-col overflow-hidden @min-[800px]:min-h-[161px] rounded-[20px] border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-2 px-5 shadow-[0_1px_2px_#00000004]",
			children: [
				background,
				t6,
				t7
			]
		});
		$[19] = background;
		$[20] = t6;
		$[21] = t7;
		$[22] = t8;
	} else t8 = $[22];
	return t8;
}
// src/client/pages/overview/components/activity-card.tsx
function ActivityCard(t0) {
	const $ = (0, react_compiler_runtime.c)(33);
	const { onMore } = t0;
	const { t } = useTranslation();
	let t1;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t1 = {
			queryKey: keys.trigger,
			queryFn: _temp$26,
			refetchInterval: 3e4
		};
		$[0] = t1;
	} else t1 = $[0];
	const { data: triggers, isLoading, error } = (0, _tanstack_react_query.useQuery)(t1);
	const now = Date.now();
	let t2;
	let t3;
	let t4;
	if ($[1] !== triggers) {
		let t5;
		if ($[5] === Symbol.for("react.memo_cache_sentinel")) {
			t5 = (trigger) => Date.parse(trigger.at) >= now - 864e5 && Date.parse(trigger.at) <= now;
			$[5] = t5;
		} else t5 = $[5];
		const recent = (triggers ?? []).filter(t5);
		t2 = recent.length;
		t3 = recent.filter(_temp2$18).length;
		let t6;
		if ($[6] === Symbol.for("react.memo_cache_sentinel")) {
			t6 = (trigger_1) => Date.parse(trigger_1.at) >= now - 36e5;
			$[6] = t6;
		} else t6 = $[6];
		t4 = recent.filter(t6);
		$[1] = triggers;
		$[2] = t2;
		$[3] = t3;
		$[4] = t4;
	} else {
		t2 = $[2];
		t3 = $[3];
		t4 = $[4];
	}
	let t5;
	if ($[7] !== t2 || $[8] !== t3 || $[9] !== t4.length) {
		t5 = {
			received: t2,
			filtered: t3,
			rate: t4.length
		};
		$[7] = t2;
		$[8] = t3;
		$[9] = t4.length;
		$[10] = t5;
	} else t5 = $[10];
	const metrics = t5;
	let t6;
	if ($[11] !== t) {
		t6 = t("overviewReceived");
		$[11] = t;
		$[12] = t6;
	} else t6 = $[12];
	let t7;
	if ($[13] !== t) {
		t7 = t("overviewLastDay");
		$[13] = t;
		$[14] = t7;
	} else t7 = $[14];
	let t8;
	if ($[15] === Symbol.for("react.memo_cache_sentinel")) {
		t8 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ActivityIcon, {
			width: 18,
			height: 18,
			className: "shrink-0"
		});
		$[15] = t8;
	} else t8 = $[15];
	let t9;
	if ($[16] !== t) {
		t9 = t("overviewMoreActivity");
		$[16] = t;
		$[17] = t9;
	} else t9 = $[17];
	let t10;
	if ($[18] !== error || $[19] !== triggers) {
		t10 = error ? void 0 : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ActivityChart, { triggers: triggers ?? [] });
		$[18] = error;
		$[19] = triggers;
		$[20] = t10;
	} else t10 = $[20];
	let t11;
	if ($[21] !== error || $[22] !== isLoading || $[23] !== metrics || $[24] !== t) {
		t11 = error ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			className: "mt-auto text-xs leading-5 text-(--dsw-alias-state-error-primary)",
			children: error instanceof Error ? error.message : "触发记录加载失败"
		}) : isLoading ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "status",
			className: "mt-auto text-xs leading-5 text-(--dsw-alias-label-tertiary)",
			children: "加载中…"
		}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
			"aria-label": `${t("overviewReceived")} ${metrics.rate}${t("overviewPerHour")}`,
			className: "flex items-baseline gap-1.5 tabular-nums",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "text-[32px] leading-10 font-semibold tracking-tight",
				children: metrics.rate
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "text-sm text-(--dsw-alias-label-secondary)",
				children: t("overviewPerHour")
			})]
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("dl", {
			className: "mt-auto flex flex-col gap-1 text-xs leading-5 text-(--dsw-alias-label-secondary)",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "flex gap-2",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("dt", { children: t("overviewTotalMessages") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("dd", {
					className: "tabular-nums",
					children: `${metrics.received} ${t("overviewItems")}`
				})]
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "flex gap-2",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("dt", { children: t("overviewFiltered") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("dd", {
					className: "tabular-nums",
					children: `${metrics.filtered} ${t("overviewItems")}`
				})]
			})]
		})] });
		$[21] = error;
		$[22] = isLoading;
		$[23] = metrics;
		$[24] = t;
		$[25] = t11;
	} else t11 = $[25];
	let t12;
	if ($[26] !== onMore || $[27] !== t10 || $[28] !== t11 || $[29] !== t6 || $[30] !== t7 || $[31] !== t9) {
		t12 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SummaryCard, {
			title: t6,
			meta: t7,
			icon: t8,
			actionLabel: t9,
			onMore,
			background: t10,
			children: t11
		});
		$[26] = onMore;
		$[27] = t10;
		$[28] = t11;
		$[29] = t6;
		$[30] = t7;
		$[31] = t9;
		$[32] = t12;
	} else t12 = $[32];
	return t12;
}
function _temp2$18(trigger_0) {
	return !trigger_0.mentioned;
}
function _temp$26() {
	return getApiSupermeshTrigger();
}
// src/client/pages/overview/components/ask-card.tsx
function AskCard() {
	const $ = (0, react_compiler_runtime.c)(31);
	const client = (0, _tanstack_react_query.useQueryClient)();
	const { openThread } = useActions();
	let t0;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = {
			queryKey: keys.pending,
			queryFn: _temp$25,
			refetchInterval: 15e3
		};
		$[0] = t0;
	} else t0 = $[0];
	const { data: pending, error: pendingError } = (0, _tanstack_react_query.useQuery)(t0);
	let t1;
	if ($[1] !== client) {
		t1 = {
			mutationFn: _temp2$17,
			onSettled: () => client.invalidateQueries({ queryKey: keys.pending })
		};
		$[1] = client;
		$[2] = t1;
	} else t1 = $[2];
	const answer = (0, _tanstack_react_query.useMutation)(t1);
	const [failure, setFailure] = (0, react.useState)(null);
	let t2;
	let t3;
	let t4;
	let t5;
	let t6;
	if ($[3] !== answer || $[4] !== failure || $[5] !== openThread || $[6] !== pending || $[7] !== pendingError) {
		t6 = Symbol.for("react.early_return_sentinel");
		bb0: {
			const asks = pending?.filter(_temp3$10) ?? [];
			let t7;
			if ($[13] !== answer) {
				t7 = (id, text) => {
					setFailure(null);
					answer.mutateAsync({
						id,
						answer: text
					}).then((result) => {
						if (!result || result.id !== id || result.answeredBy !== "user") throw new Error("答复提交失败，问题可能已处理");
					}).catch((error) => {
						setFailure(error instanceof Error ? error.message : "答复提交失败");
					});
				};
				$[13] = answer;
				$[14] = t7;
			} else t7 = $[14];
			const submit = t7;
			if (!asks.length && !failure && !pendingError) {
				t6 = null;
				break bb0;
			}
			t2 = "flex flex-col rounded-2xl border border-(--dsw-alias-border-l3) p-5";
			t3 = "待答问题";
			if ($[15] === Symbol.for("react.memo_cache_sentinel")) {
				t4 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("summary", {
					className: "cursor-pointer text-sm font-medium",
					children: "待答问题"
				});
				$[15] = t4;
			} else t4 = $[15];
			let t8;
			if ($[16] !== answer || $[17] !== openThread || $[18] !== submit) {
				t8 = (message_0) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
					className: "mt-3 flex flex-col gap-2 border-t border-(--dsw-alias-border-l3) pt-3",
					onSubmit: (event) => {
						event.preventDefault();
						const form = event.currentTarget;
						submit(message_0.id, String(new FormData(form).get("answer") ?? ""));
					},
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: "m-0 whitespace-pre-wrap",
						children: message_0.message
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-2",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
								name: "answer",
								required: true,
								"aria-label": "答复内容",
								disabled: answer.isPending
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
								type: "submit",
								size: "sm",
								variant: "primary",
								disabled: answer.isPending,
								children: "提交答复"
							}),
							message_0.threadId && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
								type: "button",
								size: "sm",
								variant: "outline",
								onClick: () => openThread(message_0.threadId),
								children: "打开话题"
							})
						]
					})]
				}, message_0.id);
				$[16] = answer;
				$[17] = openThread;
				$[18] = submit;
				$[19] = t8;
			} else t8 = $[19];
			t5 = asks.map(t8);
		}
		$[3] = answer;
		$[4] = failure;
		$[5] = openThread;
		$[6] = pending;
		$[7] = pendingError;
		$[8] = t2;
		$[9] = t3;
		$[10] = t4;
		$[11] = t5;
		$[12] = t6;
	} else {
		t2 = $[8];
		t3 = $[9];
		t4 = $[10];
		t5 = $[11];
		t6 = $[12];
	}
	if (t6 !== Symbol.for("react.early_return_sentinel")) return t6;
	let t7;
	if ($[20] !== pendingError) {
		t7 = pendingError && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			children: pendingError instanceof Error ? pendingError.message : "待答问题加载失败"
		});
		$[20] = pendingError;
		$[21] = t7;
	} else t7 = $[21];
	let t8;
	if ($[22] !== failure) {
		t8 = failure && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			children: failure
		});
		$[22] = failure;
		$[23] = t8;
	} else t8 = $[23];
	let t9;
	if ($[24] !== t2 || $[25] !== t3 || $[26] !== t4 || $[27] !== t5 || $[28] !== t7 || $[29] !== t8) {
		t9 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("details", {
			className: t2,
			"aria-label": t3,
			children: [
				t4,
				t5,
				t7,
				t8
			]
		});
		$[24] = t2;
		$[25] = t3;
		$[26] = t4;
		$[27] = t5;
		$[28] = t7;
		$[29] = t8;
		$[30] = t9;
	} else t9 = $[30];
	return t9;
}
function _temp3$10(message) {
	return message.kind === "ask";
}
function _temp2$17(input) {
	return postApiSupermeshAskIdAnswer({ id: encodeURIComponent(input.id) }, { answer: input.answer });
}
function _temp$25() {
	return getApiSupermeshPending();
}
// src/client/pages/overview/components/channel-tile.tsx
function ChannelTile(t0) {
	const $ = (0, react_compiler_runtime.c)(19);
	const { channel } = t0;
	const { t } = useTranslation();
	let t1;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t1 = {
			github: GitHubIcon,
			feishu: FeishuIcon,
			gitlab: GitLabIcon
		};
		$[0] = t1;
	} else t1 = $[0];
	const Icon = t1[channel.kind];
	const t2 = `relative flex min-w-0 flex-col items-center justify-center gap-3 rounded-xl py-3.5 ${channel.connected ? "bg-(--dsw-alias-card-fill)" : "text-(--dsw-alias-label-tertiary)"}`;
	const t3 = channel.connected ? "" : "opacity-50";
	let t4;
	if ($[1] !== Icon || $[2] !== t3) {
		t4 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Icon, {
			width: 27,
			height: 27,
			className: t3
		});
		$[1] = Icon;
		$[2] = t3;
		$[3] = t4;
	} else t4 = $[3];
	let t5;
	if ($[4] !== channel.name) {
		t5 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "max-w-full truncate text-xs leading-4",
			children: channel.name
		});
		$[4] = channel.name;
		$[5] = t5;
	} else t5 = $[5];
	const t6 = channel.connected ? "overviewConnected" : "overviewDisconnected";
	let t7;
	if ($[6] !== t || $[7] !== t6) {
		t7 = t(t6);
		$[6] = t;
		$[7] = t6;
		$[8] = t7;
	} else t7 = $[8];
	let t8;
	if ($[9] !== t7) {
		t8 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "sr-only",
			children: t7
		});
		$[9] = t7;
		$[10] = t8;
	} else t8 = $[10];
	let t9;
	if ($[11] !== channel.connected) {
		t9 = channel.connected && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "absolute top-1.5 right-1.5 flex size-3.5 items-center justify-center rounded-full",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CheckIcon, {
				width: 10,
				height: 10
			})
		});
		$[11] = channel.connected;
		$[12] = t9;
	} else t9 = $[12];
	let t10;
	if ($[13] !== t2 || $[14] !== t4 || $[15] !== t5 || $[16] !== t8 || $[17] !== t9) {
		t10 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: t2,
			children: [
				t4,
				t5,
				t8,
				t9
			]
		});
		$[13] = t2;
		$[14] = t4;
		$[15] = t5;
		$[16] = t8;
		$[17] = t9;
		$[18] = t10;
	} else t10 = $[18];
	return t10;
}
// src/client/pages/overview/components/channel-card.tsx
function ChannelCard(t0) {
	const $ = (0, react_compiler_runtime.c)(31);
	const { onMore } = t0;
	const { t } = useTranslation();
	let t1;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t1 = {
			queryKey: keys.channel,
			queryFn: _temp$24
		};
		$[0] = t1;
	} else t1 = $[0];
	const { data: channels, isLoading, error } = (0, _tanstack_react_query.useQuery)(t1);
	let T0;
	let t2;
	let t3;
	let t4;
	let t5;
	let t6;
	let t7;
	if ($[1] !== channels || $[2] !== error || $[3] !== isLoading || $[4] !== onMore || $[5] !== t) {
		const items = (channels ?? []).map(_temp2$16);
		T0 = SummaryCard;
		if ($[13] !== t) {
			t2 = t("overviewChannels");
			$[13] = t;
			$[14] = t2;
		} else t2 = $[14];
		t3 = `${items.filter(_temp3$9).length}/${items.length}`;
		if ($[15] === Symbol.for("react.memo_cache_sentinel")) {
			t4 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChannelsIcon, {
				width: 18,
				height: 18,
				className: "shrink-0"
			});
			$[15] = t4;
		} else t4 = $[15];
		if ($[16] !== t) {
			t5 = t("overviewMoreChannels");
			$[16] = t;
			$[17] = t5;
		} else t5 = $[17];
		t6 = onMore;
		t7 = error ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			className: "mt-auto text-xs leading-5 text-(--dsw-alias-state-error-primary)",
			children: error instanceof Error ? error.message : "渠道列表加载失败"
		}) : isLoading ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "status",
			className: "mt-auto text-xs leading-5 text-(--dsw-alias-label-tertiary)",
			children: "加载中…"
		}) : items.length ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "mt-auto grid min-h-[83px] grid-cols-3 gap-2.5",
			children: items.slice(0, 3).map(_temp4$5)
		}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Empty, {
			title: t("overviewChannelsEmpty"),
			description: t("overviewChannelsEmptyDescription"),
			icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChannelsIcon, {
				width: 24,
				height: 24
			})
		});
		$[1] = channels;
		$[2] = error;
		$[3] = isLoading;
		$[4] = onMore;
		$[5] = t;
		$[6] = T0;
		$[7] = t2;
		$[8] = t3;
		$[9] = t4;
		$[10] = t5;
		$[11] = t6;
		$[12] = t7;
	} else {
		T0 = $[6];
		t2 = $[7];
		t3 = $[8];
		t4 = $[9];
		t5 = $[10];
		t6 = $[11];
		t7 = $[12];
	}
	let t8;
	if ($[18] !== t) {
		t8 = t("overviewOtherChannel");
		$[18] = t;
		$[19] = t8;
	} else t8 = $[19];
	let t9;
	if ($[20] !== t8) {
		t9 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "mt-auto pt-3 text-xs leading-5 text-(--dsw-alias-label-tertiary)",
			children: t8
		});
		$[20] = t8;
		$[21] = t9;
	} else t9 = $[21];
	let t10;
	if ($[22] !== T0 || $[23] !== t2 || $[24] !== t3 || $[25] !== t4 || $[26] !== t5 || $[27] !== t6 || $[28] !== t7 || $[29] !== t9) {
		t10 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(T0, {
			title: t2,
			meta: t3,
			icon: t4,
			actionLabel: t5,
			onMore: t6,
			children: [t7, t9]
		});
		$[22] = T0;
		$[23] = t2;
		$[24] = t3;
		$[25] = t4;
		$[26] = t5;
		$[27] = t6;
		$[28] = t7;
		$[29] = t9;
		$[30] = t10;
	} else t10 = $[30];
	return t10;
}
function _temp4$5(channel_1) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChannelTile, { channel: channel_1 }, channel_1.name);
}
function _temp3$9(channel_0) {
	return channel_0.connected;
}
function _temp2$16(channel) {
	return {
		kind: channel.kind,
		name: channel.name,
		connected: channel.status === "online"
	};
}
function _temp$24() {
	return getApiSupermeshChannel();
}
// src/client/pages/overview/components/task-chart.tsx
function TaskChart(t0) {
	const $ = (0, react_compiler_runtime.c)(10);
	const { segments } = t0;
	const { t } = useTranslation();
	let t1;
	if ($[0] !== segments || $[1] !== t) {
		let t2;
		if ($[3] !== t) {
			t2 = (segment) => `${t(segment.name)} ${segment.value}`;
			$[3] = t;
			$[4] = t2;
		} else t2 = $[4];
		t1 = segments.map(t2).join(" · ");
		$[0] = segments;
		$[1] = t;
		$[2] = t1;
	} else t1 = $[2];
	let t2;
	if ($[5] !== segments) {
		t2 = segments.some(_temp$23) ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(recharts.ResponsiveContainer, {
			width: "100%",
			height: "100%",
			minWidth: 0,
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(recharts.PieChart, {
				accessibilityLayer: false,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(recharts.Pie, {
					rootTabIndex: -1,
					data: segments,
					dataKey: "value",
					nameKey: "name",
					cx: "50%",
					cy: "50%",
					innerRadius: 35,
					outerRadius: 46,
					startAngle: 90,
					endAngle: -270,
					paddingAngle: 4,
					cornerRadius: 4,
					stroke: "none",
					isAnimationActive: false,
					children: segments.map(_temp2$15)
				})
			})
		}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
			width: "100%",
			height: "100%",
			viewBox: "0 0 100 100",
			"aria-hidden": "true",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
				cx: 50,
				cy: 50,
				r: 40.5,
				fill: "none",
				stroke: "var(--dsw-alias-border-l3)",
				strokeWidth: 11
			})
		});
		$[5] = segments;
		$[6] = t2;
	} else t2 = $[6];
	let t3;
	if ($[7] !== t1 || $[8] !== t2) {
		t3 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("figure", {
			className: "pointer-events-none size-25 shrink-0 [&_*]:outline-none",
			role: "img",
			"aria-label": t1,
			children: t2
		});
		$[7] = t1;
		$[8] = t2;
		$[9] = t3;
	} else t3 = $[9];
	return t3;
}
function _temp2$15(segment_0) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(recharts.Cell, { fill: segment_0.color }, segment_0.name);
}
function _temp$23(segment_1) {
	return segment_1.value > 0;
}
// src/client/pages/overview/components/task-card.tsx
const SEGMENTS = [
	{
		name: "overviewInProgress",
		color: "var(--dsw-alias-state-business-primary)"
	},
	{
		name: "overviewCompleted",
		color: "var(--dsw-alias-state-success-primary)"
	},
	{
		name: "overviewBlocked",
		color: "var(--dsw-alias-state-error-primary)"
	}
];
function TaskCard({ onMore }) {
	const { t } = useTranslation();
	const { data: counts, isLoading, error } = (0, _tanstack_react_query.useQuery)({
		queryKey: keys.ticketCount,
		queryFn: () => getApiSupermeshTicketCount(),
		refetchInterval: 3e4
	});
	const segments = SEGMENTS.map((segment) => ({
		...segment,
		value: {
			overviewInProgress: counts?.inProgress,
			overviewCompleted: counts?.completed,
			overviewBlocked: counts?.blocked
		}[segment.name] ?? 0
	}));
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SummaryCard, {
		title: t("overviewTaskSummary"),
		icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TasksIcon, {
			width: 18,
			height: 18,
			className: "shrink-0"
		}),
		actionLabel: t("overviewMoreTasks"),
		onMore,
		children: error ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			className: "mt-auto text-xs leading-5 text-(--dsw-alias-state-error-primary)",
			children: error instanceof Error ? error.message : "任务列表加载失败"
		}) : isLoading ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "status",
			className: "mt-auto text-xs leading-5 text-(--dsw-alias-label-tertiary)",
			children: "加载中…"
		}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex min-h-0 flex-1 items-center justify-between gap-3",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "flex h-full min-w-0 flex-col",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
					className: "flex items-baseline gap-1.5 tabular-nums",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "text-[32px] leading-10 font-semibold tracking-tight",
						children: counts?.added ?? 0
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "text-xs text-(--dsw-alias-label-secondary)",
						children: t("overviewAdded")
					})]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("dl", {
					className: "mt-auto grid grid-cols-[auto_max-content] gap-x-5 gap-y-1 text-xs leading-5 text-(--dsw-alias-label-secondary)",
					children: segments.map((segment_0) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "col-span-2 grid grid-cols-subgrid items-center whitespace-nowrap",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("dt", {
							className: "flex items-center gap-2",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "size-1.5 shrink-0 rounded-full",
								style: { background: segment_0.color }
							}), t(segment_0.name)]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("dd", {
							className: "m-0 text-right tabular-nums",
							children: segment_0.value
						})]
					}, segment_0.name))
				})]
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TaskChart, { segments })]
		})
	});
}
// src/client/config/constants.ts
const AGENT_GRAPH = {
	nodeWidth: 168,
	nodeHeight: 68,
	width: 1100,
	height: 420,
	zoomMin: .5,
	zoomMax: 5
};
const AGENT_GRAPH_EDGE_COLORS = {
	flow: "var(--dsw-alias-label-tertiary)",
	dispatch: "var(--dsw-alias-state-warn-primary)",
	association: "var(--dsw-alias-state-business-primary)",
	dependency: "#a56bce"
};
// src/client/pages/overview/components/graph-edge-path.tsx
function GraphEdgePath({ edge, nodes, containers = [], selectedId }) {
	const { t } = useTranslation();
	const sourceNode = nodes.find((node) => node.id === edge.source);
	const sourceContainer = sourceNode ? void 0 : containers.find((container) => container.id === edge.source);
	const targetNode = nodes.find((node_0) => node_0.id === edge.target);
	const targetContainer = targetNode ? void 0 : containers.find((container_0) => container_0.id === edge.target);
	if (!sourceNode && !sourceContainer || !targetNode && !targetContainer) return null;
	const gap = 8;
	const sourceStacked = Boolean(sourceNode?.stackKey);
	const sourceBox = sourceNode ? {
		x: sourceNode.x,
		y: sourceNode.y,
		width: AGENT_GRAPH.nodeWidth,
		height: AGENT_GRAPH.nodeHeight + (sourceStacked ? 10 : 0)
	} : {
		x: sourceContainer.x,
		y: sourceContainer.y,
		width: sourceContainer.width,
		height: sourceContainer.height
	};
	const targetBox = targetNode ? {
		x: targetNode.x,
		y: targetNode.y,
		width: AGENT_GRAPH.nodeWidth,
		height: AGENT_GRAPH.nodeHeight
	} : {
		x: targetContainer.x,
		y: targetContainer.y,
		width: targetContainer.width,
		height: targetContainer.height
	};
	const sourceCenterX = sourceBox.x + sourceBox.width / 2;
	const targetCenterX = targetBox.x + targetBox.width / 2;
	const vertical = Math.abs(sourceCenterX - targetCenterX) < 24;
	const down = targetBox.y >= sourceBox.y;
	const sx = vertical ? targetCenterX : sourceBox.x + sourceBox.width + gap;
	const sy = vertical ? down ? sourceBox.y + sourceBox.height + gap : sourceBox.y - gap : sourceBox.y + sourceBox.height / 2;
	const tx = vertical ? targetCenterX : targetBox.x - gap;
	const ty = vertical ? down ? targetBox.y - gap : targetBox.y + targetBox.height + gap : targetBox.y + targetBox.height / 2;
	const related = !selectedId || edge.source === selectedId || edge.target === selectedId;
	const tone = edge.kind === "flow" && sourceNode?.kind === "route" ? "dispatch" : edge.kind;
	const color = AGENT_GRAPH_EDGE_COLORS[tone];
	const label = edge.kind === "association" ? t("graphAssociation") : edge.kind === "dependency" ? t("graphDependency") : null;
	const isStackEdge = targetNode?.kind === "stack";
	const endX = tx - 14;
	const middle = (sx + endX) / 2;
	const path = vertical ? `M ${sx} ${sy} L ${tx} ${ty}` : `M ${sx} ${sy} C ${middle} ${sy}, ${middle} ${ty}, ${endX} ${ty} H ${tx}`;
	const endArrow = vertical ? `M ${tx - 3.5} ${ty + (down ? -6 : 6)} L ${tx} ${ty} L ${tx + 3.5} ${ty + (down ? -6 : 6)}` : `M ${tx - 6} ${ty - 3.5} L ${tx} ${ty} L ${tx - 6} ${ty + 3.5}`;
	const startArrow = vertical ? `M ${sx - 3.5} ${sy + (down ? 6 : -6)} L ${sx} ${sy} L ${sx + 3.5} ${sy + (down ? 6 : -6)}` : `M ${sx + 6} ${sy - 3.5} L ${sx} ${sy} L ${sx + 6} ${sy + 3.5}`;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("g", {
		opacity: related ? isStackEdge ? .72 : 1 : .22,
		pointerEvents: "none",
		fill: "none",
		stroke: color,
		strokeWidth: related && selectedId ? 1.8 : 1.35,
		strokeLinecap: "round",
		strokeLinejoin: "round",
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
				d: path,
				strokeDasharray: edge.kind === "association" || isStackEdge ? "5 4" : void 0
			}),
			edge.kind !== "association" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: endArrow }),
			edge.bidirectional && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: startArrow }),
			label && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("text", {
				x: edge.kind === "dependency" ? sx - 10 : sx + 10,
				y: (sy + ty) / 2 + 4,
				fill: color,
				fontSize: 12,
				textAnchor: edge.kind === "dependency" ? "end" : "start",
				paintOrder: "stroke",
				stroke: "var(--dsw-alias-bg-layer-1)",
				strokeWidth: 6,
				strokeLinejoin: "round",
				children: label
			})
		]
	});
}
// src/client/pages/overview/components/graph-layout.ts
const ROOT_X = 36;
const PROJECT_X = 288;
const TASK_X = 560;
const ROW_STEP = AGENT_GRAPH.nodeHeight + 24;
const PROJECT_GAP = 40;
const TOP_PAD = 44;
const CONTAINER_HEADER = 36;
const CONTAINER_PAD_BOTTOM = 16;
const GRID_GAP_X = 18;
const GRID_GAP_Y = 16;
const TASK_COLLAPSE_THRESHOLD = 3;
const TASK_VISIBLE_COUNT = 2;
function ticketRank(status) {
	if (status === "running") return 0;
	if (status === "error" || status === "paused") return 1;
	if (status === "review") return 2;
	if (status === "queued") return 3;
	if (status === "idle") return 4;
	return 5;
}
function workerRank(status) {
	if (status === "running") return 0;
	if (status === "queued") return 1;
	return 2;
}
function toGraphNode(node, pos, sessions) {
	return {
		id: node.id,
		kind: node.kind === "project" ? "route" : node.kind === "ticket" ? "task" : node.kind === "worker" ? "session" : node.kind === "channel" ? "channel" : "orchestrator",
		label: node.kind === "project" ? "graphRoute" : node.kind === "ticket" ? "graphTask" : node.kind === "worker" ? "graphSession" : node.kind === "channel" ? "graphChannel" : "graphOrchestrator",
		subtitle: node.kind === "ticket" ? node.ticketId ?? node.label ?? void 0 : node.kind === "orchestrator" ? void 0 : node.label ?? void 0,
		taskId: node.ticketId ?? void 0,
		sessionId: node.sessionId,
		status: node.status,
		waiting: node.kind === "worker" && node.status === "queued",
		sessions,
		x: pos.x,
		y: pos.y
	};
}
function layoutGraph({ nodes, edges, groups }, expanded = /* @__PURE__ */ new Set()) {
	const placedNodes = [];
	const placedIds = /* @__PURE__ */ new Set();
	const containers = [];
	const layoutEdges = [];
	const addNode = (node) => {
		placedNodes.push(node);
		placedIds.add(node.id);
	};
	const sessionsOf = (ticketId) => nodes.filter((node) => node.kind === "worker" && node.ticketId === ticketId).sort((a, b) => workerRank(a.status) - workerRank(b.status)).map((worker) => ({
		id: worker.id,
		label: worker.label ?? void 0,
		status: worker.status,
		sessionId: worker.sessionId,
		waiting: worker.status === "queued"
	}));
	const membership = (id) => groups.filter((group) => group.nodeIds.includes(id)).map((group) => group.id).sort().join("|");
	const projects = nodes.filter((node) => node.kind === "project").sort((a, b) => membership(a.id).localeCompare(membership(b.id)));
	const tickets = nodes.filter((node) => node.kind === "ticket");
	let currentY = TOP_PAD;
	const sortTickets = (list) => [...list].sort((a, b) => {
		const aw = sessionsOf(a.ticketId).length > 0 ? 0 : 1;
		const bw = sessionsOf(b.ticketId).length > 0 ? 0 : 1;
		if (aw !== bw) return aw - bw;
		return ticketRank(a.status) - ticketRank(b.status);
	});
	for (const project of projects) {
		const projectTickets = sortTickets(tickets.filter((node) => node.projectId === project.projectId));
		const blockTop = currentY;
		let blockHeight = AGENT_GRAPH.nodeHeight;
		if (projectTickets.length > TASK_COLLAPSE_THRESHOLD && expanded.has(project.id)) {
			const cols = Math.min(3, Math.max(2, Math.ceil(Math.sqrt(projectTickets.length))));
			const innerStartX = 576;
			const innerStartY = blockTop + CONTAINER_HEADER;
			for (const [index, ticket] of projectTickets.entries()) {
				const col = index % cols;
				const row = Math.floor(index / cols);
				addNode(toGraphNode(ticket, {
					x: innerStartX + col * (AGENT_GRAPH.nodeWidth + GRID_GAP_X),
					y: innerStartY + row * (AGENT_GRAPH.nodeHeight + GRID_GAP_Y)
				}, sessionsOf(ticket.ticketId)));
			}
			const usedCols = Math.min(cols, projectTickets.length);
			const rows = Math.ceil(projectTickets.length / cols);
			const boxW = 32 + usedCols * AGENT_GRAPH.nodeWidth + (usedCols - 1) * GRID_GAP_X;
			const boxH = CONTAINER_HEADER + rows * AGENT_GRAPH.nodeHeight + (rows - 1) * GRID_GAP_Y + CONTAINER_PAD_BOTTOM;
			const containerId = `container:${project.id}`;
			containers.push({
				id: containerId,
				sourceId: project.id,
				stackKey: project.id,
				kind: "task",
				count: projectTickets.length,
				x: TASK_X,
				y: blockTop,
				width: boxW,
				height: boxH
			});
			layoutEdges.push({
				source: project.id,
				target: containerId,
				kind: "flow"
			});
			blockHeight = boxH;
		} else if (projectTickets.length > TASK_COLLAPSE_THRESHOLD) {
			const visible = projectTickets.slice(0, TASK_VISIBLE_COUNT);
			const hiddenCount = projectTickets.length - visible.length;
			let y = blockTop;
			for (const ticket of visible) {
				addNode(toGraphNode(ticket, {
					x: TASK_X,
					y
				}, sessionsOf(ticket.ticketId)));
				layoutEdges.push({
					source: project.id,
					target: ticket.id,
					kind: "flow"
				});
				y += ROW_STEP;
			}
			const stackId = `stack:${project.id}`;
			addNode({
				id: stackId,
				kind: "stack",
				label: "graphStackTasks",
				status: "idle",
				sessionId: null,
				stackKey: project.id,
				stackTarget: "task",
				stackCount: hiddenCount,
				x: TASK_X,
				y
			});
			layoutEdges.push({
				source: project.id,
				target: stackId,
				kind: "flow"
			});
			blockHeight = y + AGENT_GRAPH.nodeHeight - blockTop;
		} else if (projectTickets.length > 0) {
			let y = blockTop;
			for (const ticket of projectTickets) {
				addNode(toGraphNode(ticket, {
					x: TASK_X,
					y
				}, sessionsOf(ticket.ticketId)));
				layoutEdges.push({
					source: project.id,
					target: ticket.id,
					kind: "flow"
				});
				y += ROW_STEP;
			}
			blockHeight = y - (ROW_STEP - AGENT_GRAPH.nodeHeight) - blockTop;
		}
		addNode(toGraphNode(project, {
			x: PROJECT_X,
			y: blockTop + (blockHeight - AGENT_GRAPH.nodeHeight) / 2
		}));
		currentY = blockTop + blockHeight + PROJECT_GAP;
	}
	for (const ticket of tickets) {
		if (placedIds.has(ticket.id)) continue;
		if (projects.some((p) => p.projectId === ticket.projectId)) continue;
		addNode(toGraphNode(ticket, {
			x: TASK_X,
			y: currentY
		}, sessionsOf(ticket.ticketId)));
		currentY += ROW_STEP;
	}
	for (const node of nodes) {
		if (placedIds.has(node.id) || node.kind === "channel" || node.kind === "orchestrator" || node.kind === "ticket" || node.kind === "worker") continue;
		addNode(toGraphNode(node, {
			x: TASK_X,
			y: currentY
		}));
		currentY += ROW_STEP;
	}
	const bodyNodes = placedNodes.filter((n) => n.kind !== "channel" && n.kind !== "orchestrator");
	const minBodyY = bodyNodes.length ? Math.min(...bodyNodes.map((n) => n.y), ...containers.map((c) => c.y)) : 160;
	const maxBodyY = bodyNodes.length ? Math.max(...bodyNodes.map((n) => n.y + AGENT_GRAPH.nodeHeight), ...containers.map((c) => c.y + c.height)) : 280;
	const channelNode = nodes.find((node) => node.kind === "channel");
	const channelNames = channelNode?.label ? channelNode.label.split(" · ").map((item) => item.trim()).filter(Boolean) : [];
	const multiChannel = channelNames.length > 1;
	const channelExpanded = multiChannel && expanded.has("channel");
	const channelBoxH = channelExpanded ? CONTAINER_HEADER + channelNames.length * AGENT_GRAPH.nodeHeight + (channelNames.length - 1) * GRID_GAP_Y + CONTAINER_PAD_BOTTOM : AGENT_GRAPH.nodeHeight + (multiChannel ? 10 : 0);
	const channelGap = 56;
	const minOrchY = channelNode ? TOP_PAD + channelBoxH + channelGap : 156;
	const orchestratorY = Math.max(minOrchY, (minBodyY + maxBodyY - AGENT_GRAPH.nodeHeight) / 2);
	let channelSourceId = null;
	if (channelNode) {
		if (channelExpanded) {
			const containerId = "container:channel";
			const boxW = AGENT_GRAPH.nodeWidth + 32;
			const boxX = Math.max(16, 20);
			const boxY = orchestratorY - channelGap - channelBoxH;
			containers.push({
				id: containerId,
				sourceId: "orchestrator",
				stackKey: "channel",
				kind: "channel",
				count: channelNames.length,
				x: boxX,
				y: boxY,
				width: boxW,
				height: channelBoxH
			});
			for (const [index, name] of channelNames.entries()) addNode({
				id: `channel:${index}`,
				kind: "channel",
				label: "graphChannel",
				subtitle: name,
				status: channelNode.status,
				sessionId: null,
				x: 36,
				y: boxY + CONTAINER_HEADER + index * (AGENT_GRAPH.nodeHeight + GRID_GAP_Y)
			});
			channelSourceId = containerId;
		} else {
			addNode({
				...toGraphNode(channelNode, {
					x: ROOT_X,
					y: orchestratorY - channelGap - channelBoxH
				}),
				...multiChannel ? {
					stackKey: "channel",
					stackTarget: "channel",
					stackCount: channelNames.length
				} : {}
			});
			channelSourceId = channelNode.id;
		}
	}
	const orchestratorNode = nodes.find((node) => node.kind === "orchestrator");
	if (orchestratorNode) {
		addNode(toGraphNode(orchestratorNode, {
			x: ROOT_X,
			y: orchestratorY
		}));
		if (channelSourceId) layoutEdges.push({
			source: channelSourceId,
			target: orchestratorNode.id,
			kind: "flow",
			bidirectional: true
		});
		for (const project of projects) layoutEdges.push({
			source: orchestratorNode.id,
			target: project.id,
			kind: "flow"
		});
	}
	for (const edge of edges) {
		if (edge.kind !== "dependency" && edge.kind !== "association") continue;
		if (placedIds.has(edge.source) && placedIds.has(edge.target)) layoutEdges.push({
			source: edge.source,
			target: edge.target,
			kind: edge.kind
		});
	}
	return {
		nodes: placedNodes,
		edges: layoutEdges,
		containers
	};
}
function graphBounds(nodes, containers = []) {
	if (!nodes.length && !containers.length) return {
		width: AGENT_GRAPH.width,
		height: AGENT_GRAPH.height
	};
	const maxX = Math.max(0, ...nodes.map((node) => node.x + AGENT_GRAPH.nodeWidth), ...containers.map((container) => container.x + container.width)) + 56;
	const maxY = Math.max(0, ...nodes.map((node) => node.y + AGENT_GRAPH.nodeHeight + (node.kind === "stack" ? 12 : 0)), ...containers.map((container) => container.y + container.height)) + 56;
	return {
		width: Math.max(AGENT_GRAPH.width, maxX),
		height: Math.max(AGENT_GRAPH.height, maxY)
	};
}
function graphViewport(nodes, view, containers = []) {
	const bounds = graphBounds(nodes, containers);
	const width = bounds.width / view.zoom;
	const height = bounds.height / view.zoom;
	return {
		left: (bounds.width - width) / 2 + view.x,
		top: (bounds.height - height) / 2 + view.y,
		width,
		height
	};
}
function zoomViewportAt(bounds, view, targetZoom, pointer, rect) {
	const nextZoom = Math.max(AGENT_GRAPH.zoomMin, Math.min(AGENT_GRAPH.zoomMax, targetZoom));
	if (nextZoom === view.zoom || rect.width <= 0 || rect.height <= 0) return {
		...view,
		zoom: nextZoom
	};
	const curW = bounds.width / view.zoom;
	const curH = bounds.height / view.zoom;
	const curLeft = (bounds.width - curW) / 2 + view.x;
	const curTop = (bounds.height - curH) / 2 + view.y;
	const curScale = Math.min(rect.width / curW, rect.height / curH);
	const curOffsetX = (rect.width - curW * curScale) / 2;
	const curOffsetY = (rect.height - curH * curScale) / 2;
	const worldX = curLeft + (pointer.x - curOffsetX) / curScale;
	const worldY = curTop + (pointer.y - curOffsetY) / curScale;
	const nextW = bounds.width / nextZoom;
	const nextH = bounds.height / nextZoom;
	const nextScale = Math.min(rect.width / nextW, rect.height / nextH);
	const nextOffsetX = (rect.width - nextW * nextScale) / 2;
	const nextOffsetY = (rect.height - nextH * nextScale) / 2;
	const nextLeft = worldX - (pointer.x - nextOffsetX) / nextScale;
	const nextTop = worldY - (pointer.y - nextOffsetY) / nextScale;
	return {
		zoom: nextZoom,
		x: nextLeft - (bounds.width - nextW) / 2,
		y: nextTop - (bounds.height - nextH) / 2
	};
}
// src/client/pages/overview/components/graph-node-card.tsx
function GraphNodeCard(t0) {
	const $ = (0, react_compiler_runtime.c)(97);
	const { node, selected, onSelect } = t0;
	const { t } = useTranslation();
	if (node.kind === "stack") {
		const t1 = node.stackCount ?? 0;
		let t2;
		if ($[0] !== node.label || $[1] !== t || $[2] !== t1) {
			t2 = t(node.label, { count: t1 });
			$[0] = node.label;
			$[1] = t;
			$[2] = t1;
			$[3] = t2;
		} else t2 = $[3];
		const title = t2;
		let t3;
		let t4;
		if ($[4] === Symbol.for("react.memo_cache_sentinel")) {
			t3 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				"aria-hidden": "true",
				className: "pointer-events-none absolute inset-x-3 bottom-0.5 h-3 rounded-b-xl border border-t-0 border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)"
			});
			t4 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				"aria-hidden": "true",
				className: "pointer-events-none absolute inset-x-1.5 bottom-1.5 h-3 rounded-b-xl border border-t-0 border-(--dsw-alias-border-l2) bg-(--dsw-alias-bg-layer-1)"
			});
			$[4] = t3;
			$[5] = t4;
		} else {
			t3 = $[4];
			t4 = $[5];
		}
		let t5;
		if ($[6] !== t) {
			t5 = t("graphClickToExpand");
			$[6] = t;
			$[7] = t5;
		} else t5 = $[7];
		const t6 = `${title} ${t5}`;
		let t7;
		if ($[8] === Symbol.for("react.memo_cache_sentinel")) {
			t7 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Layers2Icon, {
				width: 18,
				height: 18,
				className: "shrink-0 text-(--dsw-alias-state-business-primary)"
			});
			$[8] = t7;
		} else t7 = $[8];
		let t8;
		if ($[9] !== title) {
			t8 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "block truncate text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)",
				children: title
			});
			$[9] = title;
			$[10] = t8;
		} else t8 = $[10];
		let t9;
		if ($[11] !== t) {
			t9 = t("graphClickToExpand");
			$[11] = t;
			$[12] = t9;
		} else t9 = $[12];
		let t10;
		if ($[13] !== t9) {
			t10 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "block truncate text-[11px] leading-5 text-(--dsw-alias-state-business-primary)",
				children: t9
			});
			$[13] = t9;
			$[14] = t10;
		} else t10 = $[14];
		let t11;
		if ($[15] !== t10 || $[16] !== t8) {
			t11 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				className: "min-w-0 flex-1",
				children: [t8, t10]
			});
			$[15] = t10;
			$[16] = t8;
			$[17] = t11;
		} else t11 = $[17];
		let t12;
		if ($[18] !== onSelect || $[19] !== t11 || $[20] !== t6) {
			t12 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "relative h-full w-full pb-2.5",
				children: [
					t3,
					t4,
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
						type: "button",
						"aria-label": t6,
						onClick: onSelect,
						className: "relative flex h-full w-full cursor-pointer items-center gap-3 rounded-xl border border-dashed border-(--dsw-alias-border-l2) bg-(--dsw-alias-bg-layer-1) px-3 text-left font-[inherit] shadow-xs outline-none transition-colors hover:border-(--dsw-alias-state-business-primary) hover:bg-(--dsw-alias-bg-layer-2)/40 focus-visible:outline-2 focus-visible:-outline-offset-3 focus-visible:outline-(--dsw-alias-state-business-primary)",
						children: [t7, t11]
					})
				]
			});
			$[18] = onSelect;
			$[19] = t11;
			$[20] = t6;
			$[21] = t12;
		} else t12 = $[21];
		return t12;
	}
	if (node.kind === "channel" && node.stackKey) {
		let t1;
		let t2;
		if ($[22] === Symbol.for("react.memo_cache_sentinel")) {
			t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				"aria-hidden": "true",
				className: "pointer-events-none absolute inset-x-3 bottom-0.5 h-3 rounded-b-xl border border-t-0 border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)"
			});
			t2 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				"aria-hidden": "true",
				className: "pointer-events-none absolute inset-x-1.5 bottom-1.5 h-3 rounded-b-xl border border-t-0 border-(--dsw-alias-border-l2) bg-(--dsw-alias-bg-layer-1)"
			});
			$[22] = t1;
			$[23] = t2;
		} else {
			t1 = $[22];
			t2 = $[23];
		}
		let t3;
		if ($[24] !== node.label || $[25] !== t) {
			t3 = t(node.label);
			$[24] = node.label;
			$[25] = t;
			$[26] = t3;
		} else t3 = $[26];
		let t4;
		if ($[27] !== t) {
			t4 = t("graphClickToExpand");
			$[27] = t;
			$[28] = t4;
		} else t4 = $[28];
		const t5 = `${t3}${node.subtitle ? ` ${node.subtitle}` : ""} ${t4}`;
		let t6;
		if ($[29] === Symbol.for("react.memo_cache_sentinel")) {
			t6 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChannelsIcon, {
				width: 18,
				height: 18,
				className: "shrink-0 text-(--dsw-alias-label-secondary)"
			});
			$[29] = t6;
		} else t6 = $[29];
		let t7;
		if ($[30] !== node.label || $[31] !== t) {
			t7 = t(node.label);
			$[30] = node.label;
			$[31] = t;
			$[32] = t7;
		} else t7 = $[32];
		let t8;
		if ($[33] !== t7) {
			t8 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "block truncate text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)",
				children: t7
			});
			$[33] = t7;
			$[34] = t8;
		} else t8 = $[34];
		let t9;
		if ($[35] !== node.subtitle) {
			t9 = node.subtitle && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "block truncate text-[11px] leading-5 text-(--dsw-alias-label-tertiary)",
				children: node.subtitle
			});
			$[35] = node.subtitle;
			$[36] = t9;
		} else t9 = $[36];
		let t10;
		if ($[37] !== t8 || $[38] !== t9) {
			t10 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				className: "min-w-0 flex-1",
				children: [t8, t9]
			});
			$[37] = t8;
			$[38] = t9;
			$[39] = t10;
		} else t10 = $[39];
		let t11;
		if ($[40] !== onSelect || $[41] !== t10 || $[42] !== t5) {
			t11 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "relative h-full w-full pb-2.5",
				children: [
					t1,
					t2,
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
						type: "button",
						"aria-label": t5,
						onClick: onSelect,
						className: "relative flex h-full w-full cursor-pointer items-center gap-3 rounded-xl border border-(--dsw-alias-border-l2) bg-(--dsw-alias-bg-layer-1) px-3 text-left font-[inherit] shadow-sm outline-none transition-colors hover:border-(--dsw-alias-border-l1) focus-visible:outline-2 focus-visible:-outline-offset-3 focus-visible:outline-(--dsw-alias-state-business-primary)",
						children: [t6, t10]
					})
				]
			});
			$[40] = onSelect;
			$[41] = t10;
			$[42] = t5;
			$[43] = t11;
		} else t11 = $[43];
		return t11;
	}
	const Icon = node.kind === "channel" ? ChannelsIcon : node.kind === "task" ? TasksIcon : node.kind === "session" ? AgentIcon : SupermeshIcon;
	let t1;
	let t10;
	let t2;
	let t3;
	let t4;
	let t5;
	let t6;
	let t7;
	let t8;
	let t9;
	if ($[44] !== Icon || $[45] !== node.kind || $[46] !== node.label || $[47] !== node.status || $[48] !== node.subtitle || $[49] !== node.waiting || $[50] !== onSelect || $[51] !== selected || $[52] !== t) {
		const statuses = {
			review: {
				label: "overviewStatusReview",
				tone: "warning"
			},
			running: {
				label: "overviewStatusRunning",
				tone: "info"
			},
			idle: {
				label: "ticketStatusIdle",
				tone: "quiet"
			},
			queued: {
				label: "graphQueued",
				tone: "quiet"
			},
			paused: {
				label: "ticketStatusPaused",
				tone: "danger"
			},
			error: {
				label: "overviewStatusIntervention",
				tone: "danger"
			},
			done: {
				label: "graphDone",
				tone: "success"
			},
			completed: {
				label: "graphDone",
				tone: "success"
			},
			cancelled: {
				label: "graphCancelled",
				tone: "quiet"
			}
		};
		const status = node.kind === "task" && node.status in statuses ? statuses[node.status] : void 0;
		t5 = "button";
		t6 = selected;
		let t11;
		if ($[63] !== node.label || $[64] !== t) {
			t11 = t(node.label);
			$[63] = node.label;
			$[64] = t;
			$[65] = t11;
		} else t11 = $[65];
		let t12;
		if ($[66] !== node.waiting || $[67] !== t) {
			t12 = node.waiting ? ` ${t("graphWaiting")}` : "";
			$[66] = node.waiting;
			$[67] = t;
			$[68] = t12;
		} else t12 = $[68];
		t7 = `${t11}${node.subtitle ? ` ${node.subtitle}` : ""}${t12}${status ? ` ${t(status.label)}` : ""}`;
		t8 = onSelect;
		t9 = `flex h-full w-full items-center gap-3 rounded-xl border bg-(--dsw-alias-bg-layer-1) px-3 text-left font-[inherit] shadow-sm outline-none transition-colors focus-visible:outline-2 focus-visible:-outline-offset-3 focus-visible:outline-(--dsw-alias-state-business-primary) ${node.waiting ? "border-dashed" : ""} ${selected ? "border-(--dsw-alias-state-business-primary)" : "border-(--dsw-alias-border-l2) hover:border-(--dsw-alias-border-l1)"}`;
		if ($[69] !== Icon) {
			t10 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Icon, {
				width: 18,
				height: 18,
				className: "shrink-0 text-(--dsw-alias-label-secondary)"
			});
			$[69] = Icon;
			$[70] = t10;
		} else t10 = $[70];
		t4 = "min-w-0 flex-1";
		t1 = "flex items-center gap-1.5 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)";
		let t13;
		if ($[71] !== node.label || $[72] !== t) {
			t13 = t(node.label);
			$[71] = node.label;
			$[72] = t;
			$[73] = t13;
		} else t13 = $[73];
		if ($[74] !== t13) {
			t2 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "truncate",
				children: t13
			});
			$[74] = t13;
			$[75] = t2;
		} else t2 = $[75];
		t3 = status && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
			tone: status.tone,
			className: "shrink-0 px-1.5! py-0! text-[10px]! leading-4! font-normal!",
			children: t(status.label)
		});
		$[44] = Icon;
		$[45] = node.kind;
		$[46] = node.label;
		$[47] = node.status;
		$[48] = node.subtitle;
		$[49] = node.waiting;
		$[50] = onSelect;
		$[51] = selected;
		$[52] = t;
		$[53] = t1;
		$[54] = t10;
		$[55] = t2;
		$[56] = t3;
		$[57] = t4;
		$[58] = t5;
		$[59] = t6;
		$[60] = t7;
		$[61] = t8;
		$[62] = t9;
	} else {
		t1 = $[53];
		t10 = $[54];
		t2 = $[55];
		t3 = $[56];
		t4 = $[57];
		t5 = $[58];
		t6 = $[59];
		t7 = $[60];
		t8 = $[61];
		t9 = $[62];
	}
	let t11;
	if ($[76] !== t1 || $[77] !== t2 || $[78] !== t3) {
		t11 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
			className: t1,
			children: [t2, t3]
		});
		$[76] = t1;
		$[77] = t2;
		$[78] = t3;
		$[79] = t11;
	} else t11 = $[79];
	let t12;
	if ($[80] !== node.status || $[81] !== node.subtitle || $[82] !== node.waiting || $[83] !== t) {
		t12 = (node.subtitle || node.waiting || node.status === "not_created") && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "block truncate text-[11px] leading-5 text-(--dsw-alias-label-tertiary)",
			children: node.waiting ? t("graphWaiting") : node.subtitle ?? t("graphNotCreated")
		});
		$[80] = node.status;
		$[81] = node.subtitle;
		$[82] = node.waiting;
		$[83] = t;
		$[84] = t12;
	} else t12 = $[84];
	let t13;
	if ($[85] !== t11 || $[86] !== t12 || $[87] !== t4) {
		t13 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
			className: t4,
			children: [t11, t12]
		});
		$[85] = t11;
		$[86] = t12;
		$[87] = t4;
		$[88] = t13;
	} else t13 = $[88];
	let t14;
	if ($[89] !== t10 || $[90] !== t13 || $[91] !== t5 || $[92] !== t6 || $[93] !== t7 || $[94] !== t8 || $[95] !== t9) {
		t14 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
			type: t5,
			"aria-pressed": t6,
			"aria-label": t7,
			onClick: t8,
			className: t9,
			children: [t10, t13]
		});
		$[89] = t10;
		$[90] = t13;
		$[91] = t5;
		$[92] = t6;
		$[93] = t7;
		$[94] = t8;
		$[95] = t9;
		$[96] = t14;
	} else t14 = $[96];
	return t14;
}
// src/client/pages/overview/components/graph-canvas.tsx
function GraphCanvas({ nodes, edges, groups, containers = [], onToggleExpand }) {
	const { t } = useTranslation();
	const ctx = useDshContext();
	const { zoomGraph, setGraphView, panGraph, resetGraph, setGraphFullscreen, selectAgent, openTicket } = useActions();
	const { zoom, x, y, selectedId, fullscreen } = useStore((state) => state.graph);
	const svgRef = (0, react.useRef)(null);
	const drag = (0, react.useRef)(null);
	const bounds = graphBounds(nodes, containers);
	const { width, height, left, top } = graphViewport(nodes, {
		zoom,
		x,
		y
	}, containers);
	const latest = (0, react.useRef)({
		bounds,
		zoom,
		x,
		y
	});
	latest.current = {
		bounds,
		zoom,
		x,
		y
	};
	(0, react.useEffect)(() => {
		const svg = svgRef.current;
		if (!svg) return;
		const onWheel = (event) => {
			event.preventDefault();
			const rect = svg.getBoundingClientRect();
			if (rect.width <= 0 || rect.height <= 0) return;
			const delta = Math.max(-120, Math.min(120, event.deltaY));
			const factor = Math.exp(-delta * (event.ctrlKey ? .008 : .0022));
			const current = latest.current;
			const next = zoomViewportAt(current.bounds, {
				zoom: current.zoom,
				x: current.x,
				y: current.y
			}, current.zoom * factor, {
				x: event.clientX - rect.left,
				y: event.clientY - rect.top
			}, {
				width: rect.width,
				height: rect.height
			});
			setGraphView(next);
		};
		svg.addEventListener("wheel", onWheel, { passive: false });
		return () => svg.removeEventListener("wheel", onWheel);
	}, [setGraphView]);
	(0, react.useEffect)(() => {
		if (!fullscreen) return;
		const onKeyDown = (event_0) => {
			if (event_0.key === "Escape") setGraphFullscreen(false);
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [fullscreen, setGraphFullscreen]);
	const selected = nodes.find((node) => node.id === selectedId && node.kind !== "stack");
	const boxes = groups.flatMap((group, index) => {
		const members = nodes.filter((node_0) => group.nodeIds.includes(node_0.id));
		if (!members.length) return [];
		const inset = 16 + index * 6;
		const gx = Math.min(...members.map((node_1) => node_1.x)) - inset;
		const gy = Math.min(...members.map((node_2) => node_2.y)) - 12 - index * 6;
		return [{
			...group,
			x: gx,
			y: gy,
			width: Math.max(...members.map((node_3) => node_3.x)) + AGENT_GRAPH.nodeWidth + inset - gx,
			height: Math.max(...members.map((node_4) => node_4.y)) + AGENT_GRAPH.nodeHeight + 16 + index * 6 - gy
		}];
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: fullscreen ? "flex min-h-0 flex-1 flex-col" : void 0,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: fullscreen ? "relative min-h-0 flex-1" : "relative",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
				ref: svgRef,
				viewBox: `${left} ${top} ${width} ${height}`,
				className: `block w-full touch-none select-none bg-(--dsw-alias-bg-layer-2)/40 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--dsw-alias-state-business-primary) ${fullscreen ? "h-full" : "h-105"}`,
				"aria-label": t("graphTitle"),
				role: "group",
				tabIndex: 0,
				onPointerDown: (event_1) => {
					if (event_1.button !== 0 || event_1.target.closest("button")) return;
					drag.current = {
						id: event_1.pointerId,
						x: event_1.clientX,
						y: event_1.clientY
					};
					event_1.currentTarget.setPointerCapture(event_1.pointerId);
				},
				onPointerMove: (event_2) => {
					const previous = drag.current;
					if (!previous || previous.id !== event_2.pointerId) return;
					const rect_0 = event_2.currentTarget.getBoundingClientRect();
					const scale = Math.min(rect_0.width / width, rect_0.height / height);
					if (scale > 0) panGraph((previous.x - event_2.clientX) / scale, (previous.y - event_2.clientY) / scale);
					drag.current = {
						id: event_2.pointerId,
						x: event_2.clientX,
						y: event_2.clientY
					};
				},
				onPointerUp: (event_3) => {
					drag.current = null;
					if (event_3.currentTarget.hasPointerCapture(event_3.pointerId)) event_3.currentTarget.releasePointerCapture(event_3.pointerId);
				},
				onPointerCancel: () => {
					drag.current = null;
				},
				onLostPointerCapture: () => {
					drag.current = null;
				},
				onKeyDown: (event_4) => {
					if (event_4.target !== event_4.currentTarget) return;
					const delta_0 = 40 / zoom;
					if (event_4.key === "ArrowLeft") panGraph(-delta_0, 0);
					else if (event_4.key === "ArrowRight") panGraph(delta_0, 0);
					else if (event_4.key === "ArrowUp") panGraph(0, -delta_0);
					else if (event_4.key === "ArrowDown") panGraph(0, delta_0);
					else if (event_4.key === "+" || event_4.key === "=") zoomGraph(.2);
					else if (event_4.key === "-") zoomGraph(-.2);
					else if (event_4.key === "Home") resetGraph();
					else return;
					event_4.preventDefault();
				},
				children: [
					boxes.map((group_0) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("g", {
						pointerEvents: "none",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("title", { children: group_0.label }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("rect", {
								x: group_0.x,
								y: group_0.y,
								width: group_0.width,
								height: group_0.height,
								rx: 18,
								fill: "var(--dsw-alias-state-business-primary)",
								fillOpacity: .025,
								stroke: "var(--dsw-alias-state-business-primary)",
								strokeOpacity: .5,
								strokeDasharray: "6 5"
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("text", {
								x: group_0.x + 12,
								y: group_0.y - 10,
								fill: "var(--dsw-alias-state-business-primary)",
								fontSize: 13,
								children: [t("graphSupervisor"), boxes.length > 1 ? ` · ${group_0.label}` : ""]
							})
						]
					}, group_0.id)),
					containers.map((container) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("g", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("rect", {
						x: container.x,
						y: container.y,
						width: container.width,
						height: container.height,
						rx: 16,
						fill: "var(--dsw-alias-bg-layer-1)",
						fillOpacity: .72,
						stroke: "var(--dsw-alias-border-l2)",
						strokeWidth: 1.2,
						strokeDasharray: "5 4"
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("foreignObject", {
						x: container.x + 14,
						y: container.y + 6,
						width: container.width - 28,
						height: 26,
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "flex h-full items-center justify-between gap-2 text-[11px] text-(--dsw-alias-label-secondary)",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "truncate font-medium",
								children: t(container.kind === "task" ? "graphExpandedTasks" : container.kind === "channel" ? "graphExpandedChannels" : "graphExpandedSessions", { count: container.count })
							}), onToggleExpand && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => onToggleExpand(container.stackKey),
								className: "shrink-0 cursor-pointer rounded-md border border-(--dsw-alias-border-l2) bg-(--dsw-alias-bg-layer-1) px-2 py-0.5 text-[11px] text-(--dsw-alias-label-secondary) transition-colors hover:border-(--dsw-alias-border-l1) hover:text-(--dsw-alias-label-primary)",
								children: t("graphCollapse")
							})]
						})
					})] }, container.id)),
					edges.map((edge) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(GraphEdgePath, {
						edge,
						nodes,
						containers,
						selectedId
					}, `${edge.source}-${edge.target}-${edge.kind}`)),
					nodes.map((node_5) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("foreignObject", {
						x: node_5.x,
						y: node_5.y,
						width: AGENT_GRAPH.nodeWidth,
						height: node_5.kind === "stack" || node_5.stackKey ? AGENT_GRAPH.nodeHeight + 12 : AGENT_GRAPH.nodeHeight,
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(GraphNodeCard, {
							node: node_5,
							selected: selectedId === node_5.id,
							onSelect: () => {
								if (node_5.stackKey && onToggleExpand) onToggleExpand(node_5.stackKey);
								else selectAgent(node_5.id);
							}
						})
					}, node_5.id))
				]
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "absolute top-3 right-3 flex items-center gap-1 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-1 shadow-sm",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
						size: "sm",
						variant: "ghost",
						title: t("graphZoomOut"),
						"aria-label": t("graphZoomOut"),
						disabled: zoom <= AGENT_GRAPH.zoomMin,
						onClick: () => zoomGraph(-.2),
						icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ZoomOutIcon, {
							width: 16,
							height: 16
						})
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "min-w-10 text-center text-xs tabular-nums text-(--dsw-alias-label-secondary)",
						children: `${Math.round(zoom * 100)}%`
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
						size: "sm",
						variant: "ghost",
						title: t("graphZoomIn"),
						"aria-label": t("graphZoomIn"),
						disabled: zoom >= AGENT_GRAPH.zoomMax,
						onClick: () => zoomGraph(.2),
						icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ZoomInIcon, {
							width: 16,
							height: 16
						})
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
						size: "sm",
						variant: "ghost",
						title: t("graphFit"),
						"aria-label": t("graphFit"),
						onClick: () => resetGraph(),
						icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(FitViewIcon, {
							width: 16,
							height: 16
						})
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
						size: "sm",
						variant: "ghost",
						title: t(fullscreen ? "graphExitFullscreen" : "graphFullscreen"),
						"aria-label": t(fullscreen ? "graphExitFullscreen" : "graphFullscreen"),
						"aria-pressed": fullscreen,
						onClick: () => setGraphFullscreen(!fullscreen),
						icon: fullscreen ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(MinimizeIcon, {
							width: 16,
							height: 16
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(MaximizeIcon, {
							width: 16,
							height: 16
						})
					})
				]
			})]
		}), selected && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "border-t border-(--dsw-alias-border-l3) px-5 py-3 text-xs",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "flex flex-wrap items-center gap-3",
				children: [
					selected.kind === "channel" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChannelsIcon, {
						width: 16,
						height: 16,
						className: "shrink-0 text-(--dsw-alias-label-secondary)"
					}) : selected.kind === "task" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TasksIcon, {
						width: 16,
						height: 16,
						className: "shrink-0 text-(--dsw-alias-label-secondary)"
					}) : selected.kind === "session" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(AgentIcon, {
						width: 16,
						height: 16,
						className: "shrink-0 text-(--dsw-alias-label-secondary)"
					}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SupermeshIcon, {
						width: 16,
						height: 16,
						className: "shrink-0 text-(--dsw-alias-label-secondary)"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
						className: "font-medium text-(--dsw-alias-label-primary)",
						children: [t(selected.label), selected.subtitle ? ` · ${selected.subtitle}` : ""]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "text-(--dsw-alias-label-tertiary)",
						children: t(selected.status === "not_created" ? "graphNotCreated" : selected.status === "queued" ? "graphQueued" : selected.status === "running" ? "graphRunning" : selected.status === "background" ? "graphBackground" : selected.status === "done" ? "graphDone" : selected.status === "cancelled" ? "graphCancelled" : selected.status === "idle" ? "ticketStatusIdle" : selected.status === "review" ? "overviewStatusReview" : selected.status === "completed" ? "graphDone" : selected.status === "paused" ? "ticketStatusPaused" : selected.status === "error" ? "overviewStatusIntervention" : "graphIdle")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "ml-auto flex items-center gap-2",
						children: [selected.sessionId && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
							size: "sm",
							variant: "outline",
							onClick: () => ctx.uiWorkspace.openSession(selected.sessionId),
							children: t("overviewOpenSession")
						}), selected.taskId && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
							size: "sm",
							variant: "outline",
							onClick: () => {
								if (selected.taskId) openTicket(selected.taskId);
							},
							children: t("overviewOpenDetails")
						})]
					})
				]
			}), selected.kind === "task" && selected.sessions && selected.sessions.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
				className: "mt-0.5 ml-2 flex flex-col",
				children: selected.sessions.map((session, index_0) => {
					const isLast = index_0 === selected.sessions.length - 1;
					const statusText = t(session.waiting ? "graphWaiting" : session.status === "running" ? "graphRunning" : session.status === "queued" ? "graphQueued" : "graphIdle");
					return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
						className: "relative flex min-h-6 flex-wrap items-center gap-2 py-0.5 pl-5",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								"aria-hidden": "true",
								className: `absolute top-0 left-0 w-px bg-(--dsw-alias-border-l2) ${isLast ? "h-1/2" : "bottom-0"}`
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								"aria-hidden": "true",
								className: "absolute top-1/2 left-0 h-px w-3.5 bg-(--dsw-alias-border-l2)"
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(AgentIcon, {
								width: 15,
								height: 15,
								className: "shrink-0 text-(--dsw-alias-label-secondary)"
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
								className: "text-(--dsw-alias-label-primary)",
								children: [t("graphSession"), session.label ? ` · ${session.label}` : ""]
							}),
							session.sessionId ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
								type: "button",
								title: t("overviewOpenSession"),
								"aria-label": `${statusText} · ${t("overviewOpenSession")}`,
								onClick: () => ctx.uiWorkspace.openSession(session.sessionId),
								className: "inline-flex cursor-pointer items-center gap-0.5 border-0 bg-transparent p-0 text-xs text-(--dsw-alias-state-business-primary) underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--dsw-alias-state-business-primary)",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: statusText }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconRightUpOutlineRegular, { size: 12 })]
							}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "text-(--dsw-alias-label-tertiary)",
								children: statusText
							})
						]
					}, session.id);
				})
			})]
		})]
	});
}
// src/client/pages/overview/components/graph.tsx
function Graph() {
	const $ = (0, react_compiler_runtime.c)(31);
	const { t } = useTranslation();
	const fullscreen = useStore(_temp$22);
	const [expanded, setExpanded] = (0, react.useState)(_temp2$14);
	let t0;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = {
			queryKey: keys.node,
			queryFn: _temp3$8,
			refetchInterval: 15e3
		};
		$[0] = t0;
	} else t0 = $[0];
	const { data: nodes, isLoading, error } = (0, _tanstack_react_query.useQuery)(t0);
	let t1;
	if ($[1] === Symbol.for("react.memo_cache_sentinel")) {
		t1 = {
			queryKey: keys.edge,
			queryFn: _temp4$4,
			refetchInterval: 15e3
		};
		$[1] = t1;
	} else t1 = $[1];
	const { data: edges } = (0, _tanstack_react_query.useQuery)(t1);
	let t2;
	if ($[2] === Symbol.for("react.memo_cache_sentinel")) {
		t2 = {
			queryKey: keys.group,
			queryFn: _temp5$2,
			refetchInterval: 15e3
		};
		$[2] = t2;
	} else t2 = $[2];
	const { data: groups } = (0, _tanstack_react_query.useQuery)(t2);
	let t3;
	if ($[3] !== edges || $[4] !== expanded || $[5] !== groups || $[6] !== nodes) {
		t3 = nodes ? layoutGraph({
			nodes,
			edges: edges ?? [],
			groups: groups ?? []
		}, expanded) : {
			nodes: [],
			edges: [],
			containers: []
		};
		$[3] = edges;
		$[4] = expanded;
		$[5] = groups;
		$[6] = nodes;
		$[7] = t3;
	} else t3 = $[7];
	const laid = t3;
	let t4;
	if ($[8] === Symbol.for("react.memo_cache_sentinel")) {
		t4 = (stackKey) => {
			setExpanded((previous) => {
				const next = new Set(previous);
				if (next.has(stackKey)) next.delete(stackKey);
				else next.add(stackKey);
				return next;
			});
		};
		$[8] = t4;
	} else t4 = $[8];
	const toggleExpand = t4;
	const t5 = fullscreen ? "absolute inset-0 z-20 flex flex-col overflow-hidden bg-(--dsw-alias-bg-layer-1)" : "mt-4 overflow-hidden rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)";
	let t6;
	if ($[9] !== t) {
		t6 = t("graphTitle");
		$[9] = t;
		$[10] = t6;
	} else t6 = $[10];
	let t7;
	if ($[11] !== t6) {
		t7 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
			className: "mb-0 mt-1 text-[13px] font-medium",
			children: t6
		});
		$[11] = t6;
		$[12] = t7;
	} else t7 = $[12];
	let t8;
	if ($[13] !== t) {
		t8 = t("graphDescription");
		$[13] = t;
		$[14] = t8;
	} else t8 = $[14];
	let t9;
	if ($[15] !== t8) {
		t9 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "mb-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-tertiary)",
			children: t8
		});
		$[15] = t8;
		$[16] = t9;
	} else t9 = $[16];
	let t10;
	if ($[17] !== t7 || $[18] !== t9) {
		t10 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
			className: "flex-none border-b border-(--dsw-alias-border-l3) px-5 py-2",
			children: [t7, t9]
		});
		$[17] = t7;
		$[18] = t9;
		$[19] = t10;
	} else t10 = $[19];
	let t11;
	if ($[20] !== error || $[21] !== fullscreen || $[22] !== groups || $[23] !== isLoading || $[24] !== laid || $[25] !== t) {
		t11 = error ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Empty, {
			className: fullscreen ? "flex-1" : "min-h-105",
			title: t("graphUnavailable"),
			description: error instanceof Error ? error.message : t("graphUnavailableDescription"),
			icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(AgentIcon, {
				width: 28,
				height: 28
			})
		}) : laid.nodes.length ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(GraphCanvas, {
			nodes: laid.nodes,
			edges: laid.edges,
			groups: groups ?? [],
			containers: laid.containers,
			onToggleExpand: toggleExpand
		}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Empty, {
			className: fullscreen ? "flex-1" : "min-h-105",
			title: t(isLoading ? "graphLoading" : "graphEmpty"),
			description: isLoading ? void 0 : t("graphEmptyDescription"),
			icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(AgentIcon, {
				width: 28,
				height: 28
			})
		});
		$[20] = error;
		$[21] = fullscreen;
		$[22] = groups;
		$[23] = isLoading;
		$[24] = laid;
		$[25] = t;
		$[26] = t11;
	} else t11 = $[26];
	let t12;
	if ($[27] !== t10 || $[28] !== t11 || $[29] !== t5) {
		t12 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
			className: t5,
			children: [t10, t11]
		});
		$[27] = t10;
		$[28] = t11;
		$[29] = t5;
		$[30] = t12;
	} else t12 = $[30];
	return t12;
}
function _temp5$2() {
	return getApiSupermeshGroup();
}
function _temp4$4() {
	return getApiSupermeshEdge();
}
function _temp3$8() {
	return getApiSupermeshNode();
}
function _temp2$14() {
	return /* @__PURE__ */ new Set();
}
function _temp$22(state) {
	return state.graph.fullscreen;
}
// src/client/pages/overview/components/status-tag.tsx
function StatusTag() {
	const $ = (0, react_compiler_runtime.c)(17);
	const { t } = useTranslation();
	let t0;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = {
			queryKey: keys.status,
			queryFn: _temp$21,
			refetchInterval: 1e4
		};
		$[0] = t0;
	} else t0 = $[0];
	const { data: status, isLoading, error } = (0, _tanstack_react_query.useQuery)(t0);
	if (error) {
		const t1 = error instanceof Error ? error.message : void 0;
		let t2;
		if ($[1] !== t) {
			t2 = t("graphUnavailable");
			$[1] = t;
			$[2] = t2;
		} else t2 = $[2];
		let t3;
		if ($[3] !== t2) {
			t3 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
				tone: "danger",
				children: t2
			});
			$[3] = t2;
			$[4] = t3;
		} else t3 = $[4];
		let t4;
		if ($[5] !== t1 || $[6] !== t3) {
			t4 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				title: t1,
				role: "alert",
				children: t3
			});
			$[5] = t1;
			$[6] = t3;
			$[7] = t4;
		} else t4 = $[7];
		return t4;
	}
	const t1 = status?.reason ?? void 0;
	const t2 = status?.state === "delivery_failed" ? "danger" : "quiet";
	const t3 = isLoading ? "graphLoading" : status?.state === "running" ? "graphRunning" : status?.state === "queued" ? "graphQueued" : status?.state === "delivery_failed" ? "graphDeliveryFailed" : "graphIdle";
	let t4;
	if ($[8] !== t || $[9] !== t3) {
		t4 = t(t3);
		$[8] = t;
		$[9] = t3;
		$[10] = t4;
	} else t4 = $[10];
	let t5;
	if ($[11] !== t2 || $[12] !== t4) {
		t5 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
			tone: t2,
			children: t4
		});
		$[11] = t2;
		$[12] = t4;
		$[13] = t5;
	} else t5 = $[13];
	let t6;
	if ($[14] !== t1 || $[15] !== t5) {
		t6 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			title: t1,
			children: t5
		});
		$[14] = t1;
		$[15] = t5;
		$[16] = t6;
	} else t6 = $[16];
	return t6;
}
function _temp$21() {
	return getApiSupermeshStatus();
}
// src/client/pages/ticket/components/row.tsx
function Row$1({ task, refreshedAt, className = "" }) {
	const { t } = useTranslation();
	const { openTicket } = useActions();
	const ctx = useDshContext();
	const status = {
		queued: {
			label: "ticketStatusQueued",
			tone: "quiet"
		},
		running: {
			label: "overviewStatusRunning",
			tone: "info"
		},
		idle: {
			label: "ticketStatusIdle",
			tone: "quiet"
		},
		review: {
			label: "overviewStatusReview",
			tone: "warning"
		},
		done: {
			label: "overviewCompleted",
			tone: "success"
		},
		completed: {
			label: "overviewCompleted",
			tone: "success"
		},
		cancelled: {
			label: "ticketStatusCancelled",
			tone: "quiet"
		}
	};
	const intervention = Boolean(task.prepareError || task.paused) && ![
		"done",
		"completed",
		"cancelled"
	].includes(task.status);
	const prUrl = task.prUrl && /^https?:\/\//i.test(task.prUrl) ? task.prUrl : null;
	const prNumber = prUrl?.match(/\/(?:pull|merge_requests)\/(\d+)(?:[/?#]|$)/)?.[1];
	const event = prNumber ? `PR #${prNumber}${task.prState ? ` ${task.prState}` : ""}` : task.latestTriggerKind ? `${task.latestTriggerRef ?? ""} ${task.latestTriggerKind}`.trim() : null;
	const start = task.status === "queued" ? null : task.startedAt;
	const end = task.endedAt ?? (start ? refreshedAt : null);
	const seconds = start && end ? Math.max(0, Math.floor((Date.parse(end) - Date.parse(start)) / 1e3)) : NaN;
	const duration = Number.isFinite(seconds) ? `${seconds >= 3600 ? `${Math.floor(seconds / 3600)}h ` : ""}${seconds >= 60 ? `${Math.floor(seconds / 60) % 60}m ` : ""}${seconds % 60}s` : null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
		className: `flex flex-col gap-3 border-b border-(--dsw-alias-border-l3) py-5 last:border-b-0 @min-[640px]:flex-row @min-[640px]:items-center @min-[640px]:justify-between @min-[640px]:gap-5 ${className}`.trim(),
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex min-w-0 items-start gap-3",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "mt-0.5 text-(--dsw-alias-label-tertiary)",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TasksIcon, {
					width: 17,
					height: 17
				})
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "min-w-0",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("h3", {
					className: "text-[13px] leading-5 font-medium [overflow-wrap:anywhere] m-0",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "mr-2 text-xs font-normal text-(--dsw-alias-label-tertiary)",
						children: task.id
					}), task.title]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs leading-5 text-(--dsw-alias-label-secondary)",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
						tone: intervention ? "danger" : status[task.status].tone,
						children: t(intervention ? task.paused ? "ticketStatusPaused" : "overviewStatusIntervention" : status[task.status].label)
					}), intervention ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: task.prepareError ?? t("ticketStatusPaused") }) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: `${t("overviewSource")}: ${task.channelName ?? task.channelId}` }),
						task.projectName && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							"aria-hidden": "true",
							children: "·"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: task.projectName })] }),
						event && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							"aria-hidden": "true",
							children: "·"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: event })] }),
						task.status === "idle" && task.activeSessionStatus === "running" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							"aria-hidden": "true",
							children: "·"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("overviewTriggerRunning") })] }),
						(duration || task.status === "queued") && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							"aria-hidden": "true",
							children: "·"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: `${t(task.status === "queued" ? "ticketWaitDuration" : "ticketExecutionDuration")}: ${duration ?? t("ticketDurationUnknown")}` })] })
					] })]
				})]
			})]
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex shrink-0 flex-wrap items-center gap-2 pl-[29px] @min-[640px]:pl-0",
			children: [
				prUrl && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
					size: "sm",
					variant: "outline",
					onClick: () => window.open(prUrl, "_blank", "noopener,noreferrer"),
					children: t("overviewOpenPr")
				}),
				task.activeSessionId && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
					size: "sm",
					variant: "outline",
					onClick: () => ctx.uiWorkspace.openSession(task.activeSessionId),
					children: t("overviewOpenSession")
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
					size: "sm",
					variant: "primary",
					"aria-label": `${t("overviewOpenDetails")} ${task.id}`,
					onClick: () => openTicket(task.id),
					children: t("overviewOpenDetails")
				})
			]
		})]
	});
}
// src/client/pages/overview/components/task-list.tsx
function TaskList() {
	const $ = (0, react_compiler_runtime.c)(27);
	const { t } = useTranslation();
	let t0;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = {
			queryKey: keys.ticketPage(1, 5),
			queryFn: _temp$20,
			refetchInterval: 15e3
		};
		$[0] = t0;
	} else t0 = $[0];
	const ticket = (0, _tanstack_react_query.useQuery)(t0);
	if (ticket.error) {
		const t1 = ticket.error instanceof Error ? ticket.error.message : "任务列表加载失败";
		let t2;
		if ($[1] !== t1) {
			t2 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				role: "alert",
				className: "m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)",
				children: t1
			});
			$[1] = t1;
			$[2] = t2;
		} else t2 = $[2];
		return t2;
	}
	if (ticket.isLoading) {
		let t1;
		if ($[3] === Symbol.for("react.memo_cache_sentinel")) {
			t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				role: "status",
				className: "m-0 text-xs leading-5 text-(--dsw-alias-label-tertiary)",
				children: "加载中…"
			});
			$[3] = t1;
		} else t1 = $[3];
		return t1;
	}
	let t1;
	if ($[4] !== ticket.data?.data) {
		t1 = ticket.data?.data ?? [];
		$[4] = ticket.data?.data;
		$[5] = t1;
	} else t1 = $[5];
	const list = t1;
	let t2;
	if ($[6] !== ticket.dataUpdatedAt) {
		t2 = ticket.dataUpdatedAt ? new Date(ticket.dataUpdatedAt).toISOString() : null;
		$[6] = ticket.dataUpdatedAt;
		$[7] = t2;
	} else t2 = $[7];
	const refreshedAt = t2;
	const t3 = list.length;
	let t4;
	if ($[8] !== t) {
		t4 = t("overviewTasksEmpty");
		$[8] = t;
		$[9] = t4;
	} else t4 = $[9];
	let t5;
	if ($[10] !== t) {
		t5 = t("overviewTasksEmptyDescription");
		$[10] = t;
		$[11] = t5;
	} else t5 = $[11];
	let t6;
	if ($[12] === Symbol.for("react.memo_cache_sentinel")) {
		t6 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TasksIcon, {
			width: 28,
			height: 28
		});
		$[12] = t6;
	} else t6 = $[12];
	let t7;
	if ($[13] !== t4 || $[14] !== t5) {
		t7 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Empty, {
			title: t4,
			description: t5,
			icon: t6
		});
		$[13] = t4;
		$[14] = t5;
		$[15] = t7;
	} else t7 = $[15];
	let t8;
	if ($[16] !== list || $[17] !== refreshedAt) {
		let t9;
		if ($[19] !== refreshedAt) {
			t9 = (task) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Row$1, {
				task,
				refreshedAt
			}, task.id);
			$[19] = refreshedAt;
			$[20] = t9;
		} else t9 = $[20];
		t8 = list.map(t9);
		$[16] = list;
		$[17] = refreshedAt;
		$[18] = t8;
	} else t8 = $[18];
	let t9;
	if ($[21] !== t8) {
		t9 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
			className: "pl-0",
			children: t8
		});
		$[21] = t8;
		$[22] = t9;
	} else t9 = $[22];
	let t10;
	if ($[23] !== list.length || $[24] !== t7 || $[25] !== t9) {
		t10 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(If, {
			cond: t3,
			else: t7,
			children: t9
		});
		$[23] = list.length;
		$[24] = t7;
		$[25] = t9;
		$[26] = t10;
	} else t10 = $[26];
	return t10;
}
function _temp$20() {
	return getApiSupermeshTicket({
		page: "1",
		pageSize: "5"
	});
}
// src/client/pages/overview/components/task-view-card.tsx
function TaskViewCard() {
	const $ = (0, react_compiler_runtime.c)(39);
	const { t } = useTranslation();
	const { setOverviewView } = useActions();
	const view = useStore(_temp$19);
	const t0 = (0, react.useId)();
	let t1;
	if ($[0] !== t0) {
		t1 = t0.replaceAll(":", "");
		$[0] = t0;
		$[1] = t1;
	} else t1 = $[1];
	const id = t1;
	let t2;
	if ($[2] !== t) {
		t2 = t("overviewRecent");
		$[2] = t;
		$[3] = t2;
	} else t2 = $[3];
	const t3 = `${id}-recent`;
	const t4 = `${id}-recent-panel`;
	let t5;
	if ($[4] !== t2 || $[5] !== t3 || $[6] !== t4) {
		t5 = {
			value: "recent",
			label: t2,
			id: t3,
			panelId: t4
		};
		$[4] = t2;
		$[5] = t3;
		$[6] = t4;
		$[7] = t5;
	} else t5 = $[7];
	let t6;
	if ($[8] !== t) {
		t6 = t("overviewHierarchy");
		$[8] = t;
		$[9] = t6;
	} else t6 = $[9];
	const t7 = `${id}-hierarchy`;
	const t8 = `${id}-hierarchy-panel`;
	let t9;
	if ($[10] !== t6 || $[11] !== t7 || $[12] !== t8) {
		t9 = {
			value: "hierarchy",
			label: t6,
			id: t7,
			panelId: t8
		};
		$[10] = t6;
		$[11] = t7;
		$[12] = t8;
		$[13] = t9;
	} else t9 = $[13];
	let t10;
	if ($[14] !== t5 || $[15] !== t9) {
		t10 = [t5, t9];
		$[14] = t5;
		$[15] = t9;
		$[16] = t10;
	} else t10 = $[16];
	const tabs = t10;
	let t11;
	if ($[17] !== t) {
		t11 = t("overviewTaskViews");
		$[17] = t;
		$[18] = t11;
	} else t11 = $[18];
	let t12;
	if ($[19] !== t) {
		t12 = t("overviewTaskViews");
		$[19] = t;
		$[20] = t12;
	} else t12 = $[20];
	let t13;
	if ($[21] !== setOverviewView || $[22] !== t12 || $[23] !== tabs || $[24] !== view) {
		t13 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.SegmentedTabs, {
			size: "sm",
			value: view,
			onChange: setOverviewView,
			items: tabs,
			label: t12
		});
		$[21] = setOverviewView;
		$[22] = t12;
		$[23] = tabs;
		$[24] = view;
		$[25] = t13;
	} else t13 = $[25];
	let t14;
	if ($[26] === Symbol.for("react.memo_cache_sentinel")) {
		t14 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(StatusTag, {});
		$[26] = t14;
	} else t14 = $[26];
	let t15;
	if ($[27] !== t13) {
		t15 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "mb-2 flex flex-wrap items-center justify-between gap-3",
			children: [t13, t14]
		});
		$[27] = t13;
		$[28] = t15;
	} else t15 = $[28];
	const t16 = `${id}-${view}-panel`;
	const t17 = `${id}-${view}`;
	let t18;
	if ($[29] !== view) {
		t18 = view === "recent" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TaskList, {}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Graph, {});
		$[29] = view;
		$[30] = t18;
	} else t18 = $[30];
	let t19;
	if ($[31] !== t16 || $[32] !== t17 || $[33] !== t18) {
		t19 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			id: t16,
			role: "tabpanel",
			"aria-labelledby": t17,
			tabIndex: 0,
			className: "rounded-2xl outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--dsw-alias-state-business-primary)",
			children: t18
		});
		$[31] = t16;
		$[32] = t17;
		$[33] = t18;
		$[34] = t19;
	} else t19 = $[34];
	let t20;
	if ($[35] !== t11 || $[36] !== t15 || $[37] !== t19) {
		t20 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
			"aria-label": t11,
			children: [t15, t19]
		});
		$[35] = t11;
		$[36] = t15;
		$[37] = t19;
		$[38] = t20;
	} else t20 = $[38];
	return t20;
}
function _temp$19(state) {
	return state.overview.view;
}
// src/client/pages/overview/page.tsx
function Overview() {
	const $ = (0, react_compiler_runtime.c)(14);
	const { go: navigate } = useActions();
	let t0;
	if ($[0] !== navigate) {
		t0 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChannelCard, { onMore: () => navigate("channel") });
		$[0] = navigate;
		$[1] = t0;
	} else t0 = $[1];
	let t1;
	if ($[2] !== navigate) {
		t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ActivityCard, { onMore: () => navigate("trigger") });
		$[2] = navigate;
		$[3] = t1;
	} else t1 = $[3];
	let t2;
	if ($[4] !== navigate) {
		t2 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TaskCard, { onMore: () => navigate("ticket") });
		$[4] = navigate;
		$[5] = t2;
	} else t2 = $[5];
	let t3;
	if ($[6] !== t0 || $[7] !== t1 || $[8] !== t2) {
		t3 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "@container",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-1 gap-4 @min-[800px]:grid-cols-3",
				children: [
					t0,
					t1,
					t2
				]
			})
		});
		$[6] = t0;
		$[7] = t1;
		$[8] = t2;
		$[9] = t3;
	} else t3 = $[9];
	let t4;
	let t5;
	if ($[10] === Symbol.for("react.memo_cache_sentinel")) {
		t4 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(AskCard, {});
		t5 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TaskViewCard, {});
		$[10] = t4;
		$[11] = t5;
	} else {
		t4 = $[10];
		t5 = $[11];
	}
	let t6;
	if ($[12] !== t3) {
		t6 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-col gap-7 pb-10",
			children: [
				t3,
				t4,
				t5
			]
		});
		$[12] = t3;
		$[13] = t6;
	} else t6 = $[13];
	return t6;
}
// src/client/pages/setting/components/rank-by-name.ts
function firstMatch(name, query) {
	let first;
	let from = 0;
	for (const char of query) {
		const index = name.indexOf(char, from);
		if (index < 0) return void 0;
		first ??= index;
		from = index + 1;
	}
	return first;
}
/**
* 按菜单查询过滤并排序名字：前缀命中在前，其次首个命中位置更靠前，最后保持来源顺序。
* @param items - 按来源顺序排列的候选。
* @param rawQuery - 输入框里的查询，按不区分大小写匹配；空查询原样返回。
*/
function rankByName(items, rawQuery) {
	const query = rawQuery.toLowerCase();
	if (query === "") return items;
	const ranked = [];
	items.forEach((item, index) => {
		const start = firstMatch(item.name.toLowerCase(), query);
		if (start !== void 0) ranked.push({
			item,
			prefix: start === 0,
			start,
			index
		});
	});
	ranked.sort((left, right) => Number(right.prefix) - Number(left.prefix) || left.start - right.start || left.index - right.index);
	return ranked.map((match) => match.item);
}
// src/client/pages/setting/components/model-select.tsx
function orderModelProviders(groups) {
	return [...groups].sort((left, right) => (left.id === "deepseek-account" ? 0 : left.id === "deepseek-official" ? 1 : 2) - (right.id === "deepseek-account" ? 0 : right.id === "deepseek-official" ? 1 : 2));
}
function resolveBadgeText(text, isZh) {
	if (typeof text === "string") return text;
	return (isZh ? text.zh : text.en) ?? text.en ?? text.zh ?? Object.values(text)[0] ?? "";
}
function ModelSelect({ catalog, value, pending, disabled = false, loading = false, error = null, onReload, onSelect }) {
	const { t } = useTranslation();
	const isZh = t("modelMenuModel") === "模型";
	const [open, setOpen] = (0, react.useState)(false);
	const [pane, setPane] = (0, react.useState)("root");
	const [query, setQuery] = (0, react.useState)("");
	const [highlightedIndex, setHighlightedIndex] = (0, react.useState)(null);
	const [selectionFocus, setSelectionFocus] = (0, react.useState)(false);
	const rootRef = (0, react.useRef)(null);
	const triggerRef = (0, react.useRef)(null);
	const searchRef = (0, react.useRef)(null);
	const menuRef = (0, react.useRef)(null);
	const groupsRef = (0, react.useRef)(null);
	const itemRefs = (0, react.useRef)([]);
	const id = (0, react.useId)();
	const anchorName = `--dsh-sm-model-${id.replaceAll(":", "")}`;
	const current = value ?? (catalog.default.provider && catalog.default.model ? catalog.default : null);
	const accountProviderName = t("modelProviderAccount");
	const groups = (0, react.useMemo)(() => orderModelProviders(catalog.groups).map((group) => ({
		...group,
		displayName: group.id === "deepseek-account" ? accountProviderName : group.name
	})), [catalog.groups, accountProviderName]);
	const choices = (0, react.useMemo)(() => groups.flatMap((group_0) => group_0.models.map((model) => ({
		group: group_0,
		model,
		selection: {
			provider: group_0.id,
			model: model.id,
			...model.reasoning?.defaultEffort === void 0 ? {} : { reasoningEffort: model.reasoning.defaultEffort }
		}
	}))), [groups]);
	const showSearch = choices.length > 4;
	const filteredGroups = (0, react.useMemo)(() => groups.map((group_1) => ({
		...group_1,
		models: rankByName(group_1.models, showSearch ? query.trim() : "")
	})).filter((group_2) => group_2.models.length > 0), [
		groups,
		query,
		showSearch
	]);
	const visibleModels = (0, react.useMemo)(() => filteredGroups.flatMap((group_3) => group_3.models.map((model_0) => ({
		provider: group_3.id,
		model: model_0.id,
		...model_0.reasoning?.defaultEffort === void 0 ? {} : { reasoningEffort: model_0.reasoning.defaultEffort }
	}))), [filteredGroups]);
	const currentVisibleIndex = visibleModels.findIndex((model_1) => model_1.provider === current?.provider && model_1.model === current.model);
	const activeModelIndex = Math.min(highlightedIndex ?? Math.max(0, currentVisibleIndex), visibleModels.length - 1);
	const currentChoice = choices[current === null ? -1 : choices.findIndex((choice) => choice.selection.provider === current.provider && choice.selection.model === current.model)];
	const reasoning = currentChoice?.model.reasoning;
	const effectiveEffort = current?.reasoningEffort ?? reasoning?.defaultEffort;
	const effortLabel = currentChoice === void 0 || reasoning === void 0 ? void 0 : effectiveEffort === void 0 ? t("modelEffortDefault") : reasoning.efforts.find((level) => level.id === effectiveEffort)?.name ?? effectiveEffort;
	const effortChoices = (0, react.useMemo)(() => reasoning === void 0 ? [] : [...reasoning.defaultEffort === void 0 ? [{
		key: "provider-default",
		effort: void 0,
		label: t("modelEffortDefault")
	}] : [], ...reasoning.efforts.map((effort) => ({
		key: `effort:${effort.id}`,
		effort: effort.id,
		label: effort.name
	}))], [reasoning, t]);
	const busy = pending !== null;
	const paneFocus = (0, react.useRef)(null);
	const previousShowSearch = (0, react.useRef)(showSearch);
	(0, react.useEffect)(() => {
		if (!open) return;
		const closeOutside = (event) => {
			if (rootRef.current?.contains(event.target) === true) return;
			if (menuRef.current?.contains(event.target) === true) return;
			setOpen(false);
		};
		document.addEventListener("mousedown", closeOutside);
		return () => {
			document.removeEventListener("mousedown", closeOutside);
		};
	}, [open]);
	(0, react.useLayoutEffect)(() => {
		if (!showSearch) {
			setQuery("");
			setHighlightedIndex(null);
		}
	}, [showSearch]);
	(0, react.useEffect)(() => {
		const changedSearchMode = previousShowSearch.current !== showSearch;
		previousShowSearch.current = showSearch;
		const intent = paneFocus.current ?? (changedSearchMode && pane === "model" ? "drill" : null);
		paneFocus.current = null;
		if (!open || intent === null) return;
		if (intent === "drill") {
			if (pane === "model" && showSearch && !(0, _deepseek_ai_dsh_client_ui_primitives.isMobileDevice)()) {
				searchRef.current?.focus();
				return;
			}
			(menuRef.current?.querySelector("[role=\"menuitemradio\"][aria-checked=\"true\"]:not([disabled])") ?? itemRefs.current.find((item) => item !== null && !item.disabled) ?? triggerRef.current)?.focus();
			return;
		}
		const cell = itemRefs.current[intent === "effort" ? 1 : 0];
		(cell !== null && cell !== void 0 && !cell.disabled ? cell : triggerRef.current)?.focus();
	}, [
		open,
		pane,
		showSearch
	]);
	(0, react.useEffect)(() => {
		const viewport = groupsRef.current;
		if (viewport === null) return;
		return (0, _deepseek_ai_dsh_client_ui_primitives.observeStickyMenuGroups)(viewport);
	}, [
		open,
		pane,
		filteredGroups
	]);
	(0, react.useLayoutEffect)(() => {
		if (open && pane === "model" && activeModelIndex >= 0) itemRefs.current[activeModelIndex]?.scrollIntoView({ block: "nearest" });
	}, [
		open,
		pane,
		activeModelIndex,
		visibleModels
	]);
	const show = () => {
		setSelectionFocus(false);
		triggerRef.current?.focus();
		setQuery("");
		setHighlightedIndex(null);
		if (currentChoice === void 0) paneFocus.current = "drill";
		setPane(currentChoice === void 0 ? "model" : "root");
		setOpen(true);
	};
	const changeQuery = (next) => {
		setQuery(next);
		setHighlightedIndex(0);
	};
	const close = (restoreFocus = false) => {
		setOpen(false);
		setPane("root");
		if (restoreFocus) queueMicrotask(() => {
			triggerRef.current?.focus();
		});
	};
	const closeAfterSelection = () => {
		setSelectionFocus(true);
		close(true);
	};
	const drill = (next_0) => {
		setQuery("");
		setHighlightedIndex(null);
		paneFocus.current = "drill";
		setPane(next_0);
	};
	const back = (from) => {
		paneFocus.current = from;
		setPane("root");
	};
	const submit = (selection) => {
		setSelectionFocus(true);
		triggerRef.current?.focus();
		onSelect(selection).then((ok) => {
			if (ok && rootRef.current !== null) closeAfterSelection();
		});
	};
	const choose = (selection_0) => {
		if (current?.provider === selection_0.provider && current.model === selection_0.model) {
			closeAfterSelection();
			return;
		}
		submit(selection_0);
	};
	const chooseEffort = (effort_0) => {
		if (current === null) return;
		if (effectiveEffort === effort_0) {
			closeAfterSelection();
			return;
		}
		submit({
			provider: current.provider,
			model: current.model,
			...effort_0 === void 0 ? {} : { reasoningEffort: effort_0 }
		});
	};
	const moveFocus = (offset) => {
		const items = Array.from(menuRef.current?.querySelectorAll("button[role=\"menuitem\"]:not([disabled]), button[role=\"menuitemradio\"]:not([disabled])") ?? []);
		if (items.length === 0) return;
		const active = items.findIndex((item_0) => item_0 === document.activeElement);
		items[active === -1 ? offset > 0 ? 0 : items.length - 1 : (active + offset + items.length) % items.length]?.focus();
	};
	const onRootKeyDown = (event_0) => {
		if (event_0.nativeEvent.isComposing) return;
		if (event_0.key === "Escape" && open) {
			event_0.preventDefault();
			if (pane !== "root" && currentChoice !== void 0) back(pane);
			else close(true);
			return;
		}
		if (!open) return;
		if (pane === "model" && showSearch && (event_0.key === "ArrowDown" || event_0.key === "ArrowUp")) {
			event_0.preventDefault();
			if (!busy && visibleModels.length > 0) {
				const direction = event_0.key === "ArrowDown" ? 1 : -1;
				setHighlightedIndex((activeModelIndex + direction + visibleModels.length) % visibleModels.length);
				searchRef.current?.focus();
			}
			return;
		}
		if (pane === "model" && showSearch && event_0.target instanceof HTMLInputElement && (event_0.key === "Enter" || event_0.key === "Tab" && !event_0.shiftKey)) {
			if (event_0.key === "Tab" && visibleModels.length === 0) return;
			event_0.preventDefault();
			const highlighted = visibleModels[activeModelIndex];
			if (!busy && highlighted !== void 0) choose(highlighted);
			return;
		}
		if (event_0.key === "Tab") {
			if (event_0.shiftKey) {
				event_0.preventDefault();
				if (pane !== "root" && currentChoice !== void 0) back(pane);
				else close(true);
				return;
			}
			const focused = document.activeElement;
			const rows = Array.from(menuRef.current?.querySelectorAll("button[role=\"menuitem\"]:not([disabled]), button[role=\"menuitemradio\"]:not([disabled])") ?? []);
			if (focused instanceof HTMLButtonElement && rows.includes(focused)) {
				event_0.preventDefault();
				focused.click();
				return;
			}
			if (focused !== triggerRef.current) return;
			event_0.preventDefault();
			if (pane === "model" && showSearch) {
				setHighlightedIndex(null);
				searchRef.current?.focus();
				return;
			}
			(menuRef.current?.querySelector("[role=\"menuitemradio\"][aria-checked=\"true\"]:not([disabled])") ?? rows.find((item_1) => !item_1.disabled))?.focus();
			return;
		}
		if (event_0.key === "ArrowDown" || event_0.key === "ArrowUp") {
			event_0.preventDefault();
			moveFocus(event_0.key === "ArrowDown" ? 1 : -1);
		}
	};
	const onBlur = (event_1) => {
		if (event_1.relatedTarget instanceof Node && (rootRef.current?.contains(event_1.relatedTarget) === true || menuRef.current?.contains(event_1.relatedTarget) === true)) return;
		close();
	};
	const waiting = currentChoice === void 0 && loading;
	const modelLabel = waiting ? t("modelTriggerLoading") : currentChoice?.model.name ?? current?.model ?? t("modelTriggerFallback");
	const triggerTitle = effortLabel === void 0 ? modelLabel : `${modelLabel} · ${effortLabel}`;
	const triggerAria = waiting ? t("modelTriggerLoading") : currentChoice === void 0 ? t("modelTriggerFallback") : effortLabel === void 0 ? t("modelTriggerAria", { model: modelLabel }) : t("modelTriggerAriaEffort", {
		model: modelLabel,
		effort: effortLabel
	});
	const renderModelName = (model_2, placement) => {
		if (model_2.badge === void 0) return model_2.name;
		const badge = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
			className: "flex-none",
			tone: model_2.badge.tone,
			children: resolveBadgeText(model_2.badge.text, isZh)
		});
		return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
			className: "inline-flex max-w-full items-center gap-1 whitespace-nowrap align-baseline",
			children: [
				placement === "trigger" ? badge : null,
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "min-w-0 truncate",
					children: model_2.name
				}),
				placement === "trigger" ? null : badge
			]
		});
	};
	let itemIndex = 0;
	let modelIndex = 0;
	const itemRef = () => {
		const at = itemIndex++;
		return (node) => {
			itemRefs.current[at] = node;
		};
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		ref: rootRef,
		className: "relative min-w-0",
		onKeyDown: onRootKeyDown,
		onBlur,
		onMouseDown: (event_2) => {
			if (event_2.target instanceof Element && event_2.target.closest("button") !== null) event_2.preventDefault();
		},
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
			ref: triggerRef,
			type: "button",
			className: "inline-flex h-8 max-w-[360px] min-w-0 cursor-pointer items-center gap-1.5 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2) pr-2 pl-2.5 text-xs leading-4 font-normal text-(--dsw-alias-label-primary) outline-none transition-colors hover:bg-(--dsw-alias-interactive-bg-hover) aria-[expanded=true]:bg-(--dsw-alias-interactive-bg-hover) focus-visible:ring-2 focus-visible:ring-(--dsw-alias-state-business-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed) data-[selection-focus]:focus-visible:ring-0",
			style: { anchorName },
			"aria-label": triggerAria,
			"aria-haspopup": "menu",
			"aria-expanded": open,
			"aria-controls": open ? `${id}-menu` : void 0,
			title: triggerTitle,
			"aria-busy": busy,
			"data-selection-focus": selectionFocus ? "" : void 0,
			onBlur: () => {
				setSelectionFocus(false);
			},
			disabled,
			onClick: () => {
				if (open) close(true);
				else show();
			},
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "min-w-0 truncate",
					children: currentChoice === void 0 ? modelLabel : renderModelName(currentChoice.model, "trigger")
				}),
				effortLabel !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "min-w-0 shrink-[1000] truncate text-(--dsw-alias-label-tertiary)",
					children: effortLabel
				}),
				busy ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.StateDot, { state: "ongoing" }) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconChevronDownOutlineRegular, {
					size: 15,
					className: `flex-none translate-y-[0.5px] text-(--dsw-alias-label-tertiary) transition-transform duration-120 ${open ? "rotate-180" : ""}`
				})
			]
		}), open && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(_deepseek_ai_dsh_client_ui_primitives.MenuSurface, {
			ref: menuRef,
			id: `${id}-menu`,
			className: "fixed z-[1100] m-0 box-border flex h-fit max-h-[min(360px,calc(100dvh-96px))] w-fit max-w-[min(420px,calc(100vw-24px))] min-w-[min(240px,calc(100vw-24px))] flex-col overflow-hidden border-0 p-1 text-(--dsw-alias-label-primary)",
			style: {
				"position": "fixed",
				"positionAnchor": anchorName,
				"top": "calc(anchor(bottom) + 4px)",
				"right": "anchor(right)",
				"left": "auto",
				"bottom": "auto",
				"positionTryFallbacks": "flip-block",
				"--dsw-elevation-stroke-color": "var(--dsw-alias-border-l1)",
				"boxShadow": "var(--dsw-elevation-prominent)",
				"--dsh-scrollbar-thumb": "var(--dsw-alias-scrollbar-bg-l2)",
				"--dsh-scrollbar-thumb-hover": "var(--dsw-alias-scrollbar-hover-l2)"
			},
			role: pane === "model" ? "group" : "menu",
			"aria-label": t("modelMenuAria"),
			"aria-busy": loading || busy,
			children: [
				pane === "root" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
					ref: itemRef(),
					type: "button",
					role: "menuitem",
					className: "box-border flex h-[34px] w-auto min-w-full cursor-pointer items-center gap-1.5 rounded-[var(--dsw-radius-md)] border-0 bg-transparent px-2 text-left text-[13px] leading-5 text-(--dsw-alias-label-primary) outline-none hover:bg-(--dsw-alias-interactive-bg-hover) focus-visible:bg-(--dsw-alias-interactive-bg-hover)",
					onClick: () => {
						drill("model");
					},
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "flex-none whitespace-nowrap",
							children: t("modelMenuModel")
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "min-w-0 flex-1 truncate text-right text-(--dsw-alias-label-tertiary)",
							children: currentChoice === void 0 ? modelLabel : renderModelName(currentChoice.model, "menu")
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconChevronRightOutlineRegular, { className: "size-3 flex-none text-(--dsw-alias-menu-icon)" })
					]
				}), reasoning !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
					ref: itemRef(),
					type: "button",
					role: "menuitem",
					className: "box-border flex h-[34px] w-auto min-w-full cursor-pointer items-center gap-1.5 rounded-[var(--dsw-radius-md)] border-0 bg-transparent px-2 text-left text-[13px] leading-5 text-(--dsw-alias-label-primary) outline-none hover:bg-(--dsw-alias-interactive-bg-hover) focus-visible:bg-(--dsw-alias-interactive-bg-hover)",
					onClick: () => {
						drill("effort");
					},
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "flex-none whitespace-nowrap",
							children: t("modelMenuEffort")
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "min-w-0 flex-1 truncate text-right text-(--dsw-alias-label-tertiary)",
							children: effortLabel
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconChevronRightOutlineRegular, { className: "size-3 flex-none text-(--dsw-alias-menu-icon)" })
					]
				})] }),
				pane === "model" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
					showSearch && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "relative mt-0.5 mb-[3px] shrink-0",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
							ref: searchRef,
							className: `flex h-auto rounded-[var(--dsw-radius-md)] !border-0 !bg-transparent px-[7px] py-[5px] !text-xs ${query !== "" ? "pr-[34px]" : ""}`,
							type: "text",
							role: "searchbox",
							"aria-label": t("modelSearchPlaceholder"),
							"aria-controls": `${id}-models`,
							"aria-activedescendant": activeModelIndex < 0 ? void 0 : `${id}-model-${activeModelIndex}`,
							placeholder: t("modelSearchPlaceholder"),
							value: query,
							readOnly: busy,
							onChange: (event_3) => {
								changeQuery(event_3.target.value);
							}
						}), query !== "" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "absolute top-1/2 right-1 inline-flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-(--dsw-alias-label-secondary) outline-none hover:bg-(--dsw-alias-interactive-bg-hover) focus-visible:bg-(--dsw-alias-interactive-bg-hover)",
							"aria-label": t("modelSearchClear"),
							disabled: busy,
							onClick: () => {
								changeQuery("");
								searchRef.current?.focus();
							},
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconCloseFillRegular, {})
						})]
					}),
					loading && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "p-2 text-xs leading-[18px] text-(--dsw-alias-label-tertiary)",
						children: t("modelStatusLoading")
					}),
					error !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "mb-[3px] flex items-start justify-between gap-1.5 rounded-[var(--dsw-radius-md)] bg-(--dsw-alias-interactive-bg-hover-danger) px-[7px] py-1.5 text-[11px] leading-4 text-(--dsw-alias-state-error-primary)",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: error }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "flex-none cursor-pointer border-0 bg-transparent p-0 font-[inherit] font-semibold text-inherit",
							onClick: onReload,
							children: t("modelRetry")
						})]
					}),
					catalog.failures.map((failure) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "mb-[3px] flex items-start justify-between gap-1.5 rounded-[var(--dsw-radius-md)] bg-(--dsw-alias-bg-module-platform) px-[7px] py-1.5 text-[11px] leading-4 text-(--dsw-alias-state-warn-label)",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("modelGroupFailed", {
							name: failure.id === "deepseek-account" ? accountProviderName : failure.name,
							message: failure.message
						}) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "flex-none cursor-pointer border-0 bg-transparent p-0 font-[inherit] font-semibold text-inherit",
							onClick: onReload,
							children: t("modelRetry")
						})]
					}, failure.id)),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						ref: groupsRef,
						id: `${id}-models`,
						className: "scrollable min-h-0 overflow-x-hidden overflow-y-auto",
						role: "menu",
						"aria-label": t("modelMenuModel"),
						hidden: filteredGroups.length === 0,
						children: filteredGroups.map((group_4) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.MenuGroup, {
							label: group_4.displayName,
							children: group_4.models.map((model_3) => {
								const index = modelIndex++;
								const selected = current?.provider === group_4.id && current.model === model_3.id;
								const highlighted_0 = index === activeModelIndex;
								return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
									ref: itemRef(),
									type: "button",
									role: "menuitemradio",
									"aria-checked": selected,
									id: `${id}-model-${index}`,
									tabIndex: showSearch ? -1 : 0,
									onFocus: () => {
										setHighlightedIndex(index);
									},
									"data-highlighted": highlighted_0 ? "" : void 0,
									className: `box-border flex min-h-[34px] w-auto max-w-full min-w-full cursor-pointer items-center gap-1.5 rounded-[var(--dsw-radius-md)] border-0 px-[7px] py-[5px] text-left text-inherit outline-none focus-visible:bg-(--dsw-alias-interactive-bg-hover) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed) ${highlighted_0 && !busy ? "bg-(--dsw-alias-interactive-bg-hover)" : "bg-transparent"}`,
									onMouseMove: busy || highlighted_0 ? void 0 : () => {
										if (showSearch) setHighlightedIndex(index);
										else itemRefs.current[index]?.focus();
									},
									title: model_3.name,
									disabled: busy,
									onClick: () => {
										choose({
											provider: group_4.id,
											model: model_3.id,
											...model_3.reasoning?.defaultEffort === void 0 ? {} : { reasoningEffort: model_3.reasoning.defaultEffort }
										});
									},
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "flex min-w-0 flex-1 flex-col",
										children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: "truncate text-[13px] leading-[18px] font-normal text-inherit",
											children: renderModelName(model_3, "option")
										})
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "grid w-3.5 flex-none place-items-center text-(--dsw-alias-label-primary) [&_svg]:size-3.5",
										children: pending?.provider === group_4.id && pending.model === model_3.id ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.StateDot, { state: "ongoing" }) : selected ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconCheckOutlineRegular, {}) : null
									})]
								}, model_3.id);
							})
						}, group_4.id))
					}),
					!loading && filteredGroups.length === 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "p-2 text-xs leading-[18px] text-(--dsw-alias-label-tertiary)",
						role: "status",
						children: t(choices.length === 0 ? "modelEmpty" : "modelSearchEmpty")
					})
				] }),
				pane === "effort" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "scrollable min-h-0 overflow-x-hidden overflow-y-auto",
					children: effortChoices.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "p-2 text-xs leading-[18px] text-(--dsw-alias-label-tertiary)",
						children: t("modelEmptyEfforts")
					}) : effortChoices.map((level_0) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
						ref: itemRef(),
						type: "button",
						role: "menuitemradio",
						"aria-checked": effectiveEffort === level_0.effort,
						className: "box-border flex min-h-[34px] w-auto min-w-full cursor-pointer items-center gap-1.5 rounded-[var(--dsw-radius-md)] border-0 bg-transparent px-[7px] py-[5px] text-left text-inherit outline-none hover:bg-(--dsw-alias-interactive-bg-hover) focus-visible:bg-(--dsw-alias-interactive-bg-hover) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)",
						disabled: busy,
						onClick: () => {
							chooseEffort(level_0.effort);
						},
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "flex min-w-0 flex-1 flex-col",
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "truncate text-[13px] leading-[18px] font-normal text-inherit",
								children: level_0.label
							})
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "grid w-3.5 flex-none place-items-center text-(--dsw-alias-label-primary) [&_svg]:size-3.5",
							children: pending !== null && pending.provider === current?.provider && pending.model === current.model && pending.reasoningEffort === level_0.effort ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.StateDot, { state: "ongoing" }) : effectiveEffort === level_0.effort ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconCheckOutlineRegular, {}) : null
						})]
					}, level_0.key))
				})
			]
		})]
	});
}
// src/client/pages/setting/components/preset-select.tsx
const BUILTIN_COPY = {
	standard: {
		name: "presetStandardName",
		description: "presetStandardDescription"
	},
	ptc: {
		name: "presetPtcName",
		description: "presetPtcDescription"
	},
	minimal: {
		name: "presetMinimalName",
		description: "presetMinimalDescription"
	},
	cordis: {
		name: "presetCordisName",
		description: "presetCordisDescription"
	}
};
function presetCopy(preset, t) {
	const builtin = BUILTIN_COPY[preset.id];
	if (builtin) return {
		name: t(builtin.name),
		description: t(builtin.description)
	};
	return {
		name: preset.name ?? preset.id,
		description: preset.description
	};
}
function PresetSelect({ catalog, pending, disabled = false, onSelect }) {
	const { t } = useTranslation();
	const [open, setOpen] = (0, react.useState)(false);
	const defaultPreset = catalog.presets.find((preset) => preset.id === catalog.defaultId);
	const defaultName = defaultPreset ? presetCopy(defaultPreset, t).name : catalog.defaultId;
	const selectedPreset = catalog.selected ? catalog.presets.find((preset_0) => preset_0.id === catalog.selected) : void 0;
	const isDefault = catalog.selected === null;
	const primaryLabel = isDefault ? defaultName : selectedPreset ? presetCopy(selectedPreset, t).name : catalog.selected;
	const items = [
		{
			id: "",
			label: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				className: "flex max-w-72 flex-col gap-0.5 py-0.5",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "text-[13px] leading-[18px] font-normal text-(--dsw-alias-label-primary)",
					children: t("settingWorkerPresetDefault", { name: defaultName })
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "text-[11px] leading-4 whitespace-normal text-(--dsw-alias-label-tertiary)",
					children: t("settingWorkerPresetDefaultDesc")
				})]
			})
		},
		...catalog.presets.length > 0 ? [{
			type: "separator",
			id: "preset-divider"
		}] : [],
		...catalog.presets.map((preset_1) => {
			const copy = presetCopy(preset_1, t);
			return {
				id: preset_1.id,
				disabled: Boolean(preset_1.broken),
				label: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					className: "flex max-w-72 flex-col gap-0.5 py-0.5",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
						className: "flex items-center gap-1.5 text-[13px] leading-[18px] font-normal text-(--dsw-alias-label-primary)",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "truncate",
							children: copy.name
						}), preset_1.broken && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
							tone: "warning",
							children: t("settingWorkerPresetBroken")
						})]
					}), copy.description && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "text-[11px] leading-4 whitespace-normal text-(--dsw-alias-label-tertiary)",
						children: copy.description
					})]
				})
			};
		})
	];
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Menu, {
		open,
		onClose: () => setOpen(false),
		items,
		selectedId: catalog.selected ?? "",
		onSelect: (id) => {
			setOpen(false);
			onSelect(id === "" ? null : id);
		},
		align: "end",
		side: "bottom",
		portal: true,
		anchor: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
			type: "button",
			className: "inline-flex h-8 max-w-[240px] min-w-0 cursor-pointer items-center gap-1.5 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2) pr-2 pl-2.5 text-xs leading-4 font-normal text-(--dsw-alias-label-primary) outline-none transition-colors hover:bg-(--dsw-alias-interactive-bg-hover) aria-[expanded=true]:bg-(--dsw-alias-interactive-bg-hover) focus-visible:ring-2 focus-visible:ring-(--dsw-alias-state-business-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)",
			"aria-haspopup": "menu",
			"aria-expanded": open,
			"aria-label": t("settingWorkerPreset"),
			title: `${t("settingWorkerPreset")} · ${primaryLabel}`,
			disabled: disabled || pending,
			onClick: () => setOpen((current) => !current),
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "min-w-0 truncate",
					children: primaryLabel
				}),
				isDefault && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "min-w-0 shrink-[1000] truncate text-(--dsw-alias-label-tertiary)",
					children: t("settingWorkerPresetDefaultTag")
				}),
				pending ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.StateDot, { state: "ongoing" }) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconChevronDownOutlineRegular, {
					size: 15,
					className: `flex-none translate-y-[0.5px] text-(--dsw-alias-label-tertiary) transition-transform duration-120 ${open ? "rotate-180" : ""}`
				})
			]
		})
	});
}
// src/client/pages/setting/components/agents.tsx
const ROLES = [
	{
		role: "main",
		label: "settingAgentsMain",
		description: "settingAgentsMainDesc",
		icon: GitForkIcon
	},
	{
		role: "project",
		label: "settingAgentsProject",
		description: "settingAgentsProjectDesc",
		icon: Layers2Icon
	},
	{
		role: "supervisor",
		label: "settingAgentsSupervisor",
		description: "settingAgentsSupervisorDesc",
		icon: UsersRoundIcon
	},
	{
		role: "worker",
		label: "settingAgentsWorker",
		description: "settingAgentsWorkerDesc",
		icon: AgentIcon
	}
];
function Agents() {
	const { t } = useTranslation();
	const client = (0, _tanstack_react_query.useQueryClient)();
	const models = (0, _tanstack_react_query.useQuery)({
		queryKey: keys.agentModel,
		queryFn: () => getApiSupermeshAgentModel()
	});
	const catalog = (0, _tanstack_react_query.useQuery)({
		queryKey: keys.agentModelCatalog,
		queryFn: () => getApiSupermeshAgentModelCatalog()
	});
	const presets = (0, _tanstack_react_query.useQuery)({
		queryKey: keys.agentPreset,
		queryFn: () => getApiSupermeshAgentPreset()
	});
	const saveAgentModel = (0, _tanstack_react_query.useMutation)({
		mutationFn: (input) => patchApiSupermeshAgentModel(input),
		onSettled: () => client.invalidateQueries({ queryKey: keys.agentModel })
	});
	const saveAgentPreset = (0, _tanstack_react_query.useMutation)({
		mutationFn: (preset) => patchApiSupermeshAgentPreset({ preset }),
		onSettled: () => client.invalidateQueries({ queryKey: keys.agentPreset })
	});
	const [pending, setPending] = (0, react.useState)(null);
	const [failed, setFailed] = (0, react.useState)(null);
	const [presetFailed, setPresetFailed] = (0, react.useState)(false);
	const submitModel = async (role, selection) => {
		if (pending !== null) return false;
		setPending({
			role,
			selection
		});
		setFailed(null);
		try {
			await saveAgentModel.mutateAsync({
				role,
				provider: selection.provider,
				model: selection.model,
				...selection.reasoningEffort ? { reasoningEffort: selection.reasoningEffort } : {}
			});
			return true;
		} catch {
			setFailed(role);
			return false;
		} finally {
			setPending(null);
		}
	};
	const submitPreset = async (preset_0) => {
		setPresetFailed(false);
		try {
			await saveAgentPreset.mutateAsync(preset_0);
		} catch {
			setPresetFailed(true);
		}
	};
	const failedMessage = models.error?.message ?? catalog.error?.message;
	if ((models.isLoading || catalog.isLoading) && !failedMessage) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
		role: "status",
		className: "m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)",
		children: t("settingAgentsLoading")
	});
	if (!models.data || !catalog.data) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
		role: "alert",
		className: "m-0 text-xs text-(--dsw-alias-state-error-primary)",
		children: t("settingAgentsCatalogError", { error: failedMessage ?? "" })
	});
	const catalogue = catalog.data;
	const current = models.data;
	const fallback = catalogue.default;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
		className: "rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)",
		"aria-labelledby": "supermesh-agents",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
			className: "px-5 py-4",
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
					id: "supermesh-agents",
					className: "m-0 text-sm font-medium text-(--dsw-alias-label-primary)",
					children: t("settingAgents")
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: "m-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-secondary)",
					children: t("settingAgentsHelp")
				}),
				catalogue.groups.length === 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					role: "status",
					className: "m-0 mt-1.5 text-[11px] leading-5 text-(--dsw-alias-label-tertiary)",
					children: t("settingAgentsEmpty")
				}),
				fallback.provider && fallback.model && catalogue.groups.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: "m-0 mt-1 text-[11px] leading-4 text-(--dsw-alias-label-tertiary)",
					children: t("settingAgentsDefault", { model: `${fallback.provider} / ${fallback.model}${fallback.reasoningEffort ? ` · ${fallback.reasoningEffort}` : ""}` })
				}),
				catalog.error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					role: "alert",
					className: "m-0 mt-1.5 text-xs text-(--dsw-alias-state-error-primary)",
					children: t("settingAgentsCatalogError", { error: catalog.error.message })
				})
			]
		}), ROLES.map(({ role: role_0, label, description, icon: Icon }) => {
			const entry = current[role_0];
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "flex flex-wrap items-center justify-between gap-3 border-t border-(--dsw-alias-border-l3) px-5 py-4",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "flex min-w-0 items-start gap-2.5",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-(--dsw-alias-card-fill) text-(--dsw-alias-label-secondary)",
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Icon, {
							width: 14,
							height: 14
						})
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "min-w-0",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", {
								className: "m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)",
								children: t(label)
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: "m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)",
								children: t(description)
							}),
							failed === role_0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								role: "alert",
								className: "m-0 mt-1 text-xs text-(--dsw-alias-state-error-primary)",
								children: t("settingAgentsFailed")
							}),
							role_0 === "worker" && presetFailed && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								role: "alert",
								className: "m-0 mt-1 text-xs text-(--dsw-alias-state-error-primary)",
								children: t("settingWorkerPresetFailed")
							})
						]
					})]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "flex shrink-0 items-center gap-2",
					children: [role_0 === "worker" && presets.data && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PresetSelect, {
						catalog: presets.data,
						pending: saveAgentPreset.isPending,
						onSelect: submitPreset
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ModelSelect, {
						catalog: catalogue,
						value: entry,
						pending: pending?.role === role_0 ? pending.selection : null,
						disabled: pending !== null && pending.role !== role_0,
						loading: catalog.isFetching,
						error: catalog.error?.message ?? null,
						onReload: () => {
							catalog.refetch();
						},
						onSelect: (selection_0) => submitModel(role_0, selection_0)
					})]
				})]
			}, role_0);
		})]
	});
}
// src/client/pages/setting/components/administrators-input.tsx
const USERNAME_PATTERN = /^[a-z0-9][\w.-]{0,254}$/i;
function isValidAdministrator(name) {
	return USERNAME_PATTERN.test(name);
}
function AdministratorsInput(t0) {
	const $ = (0, react_compiler_runtime.c)(23);
	const { id, value, disabled, invalid, describedBy, onChange } = t0;
	const { t } = useTranslation();
	const [adding, setAdding] = (0, react.useState)(false);
	const [draft, setDraft] = (0, react.useState)("");
	const [draftError, setDraftError] = (0, react.useState)(false);
	const inputRef = (0, react.useRef)(null);
	const items = value.map(_temp$18).filter(Boolean);
	let t1;
	let t2;
	if ($[0] !== adding) {
		t1 = () => {
			if (adding) inputRef.current?.focus();
		};
		t2 = [adding];
		$[0] = adding;
		$[1] = t1;
		$[2] = t2;
	} else {
		t1 = $[1];
		t2 = $[2];
	}
	(0, react.useEffect)(t1, t2);
	const commit = (raw, t3) => {
		const keepOpen = t3 === void 0 ? false : t3;
		const tokens = raw.split(/[,\s]+/).map(_temp2$13).filter(Boolean);
		if (tokens.length === 0) {
			setDraft("");
			setDraftError(false);
			if (!keepOpen) setAdding(false);
			return true;
		}
		const next = [...items];
		const seen = new Set(items.map(_temp3$7));
		const bad = [];
		for (const token_0 of tokens) {
			if (!isValidAdministrator(token_0) || next.length >= 100) {
				bad.push(token_0);
				continue;
			}
			if (!seen.has(token_0.toLowerCase())) {
				seen.add(token_0.toLowerCase());
				next.push(token_0);
			}
		}
		if (next.length !== items.length) onChange(next);
		setDraft(bad.join(" "));
		setDraftError(bad.length > 0);
		if (bad.length === 0 && !keepOpen) setAdding(false);
		return bad.length === 0;
	};
	const remove = (target) => {
		onChange(items.filter((item) => item !== target));
	};
	const hasError = invalid || draftError;
	const t4 = "flex flex-col gap-1.5";
	const t5 = "flex flex-wrap items-center gap-1.5";
	const t6 = items.map((name_1) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
		className: "inline-flex h-7 max-w-full items-center gap-1 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) pr-1.5 pl-2.5 font-mono text-xs text-(--dsw-alias-label-primary)",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "truncate",
			children: name_1
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
			type: "button",
			disabled,
			"aria-label": t("settingAdministratorsRemove", { name: name_1 }),
			onClick: () => remove(name_1),
			className: "inline-flex size-4 cursor-pointer items-center justify-center rounded border-0 bg-transparent p-0 text-(--dsw-alias-label-tertiary) hover:bg-(--dsw-alias-interactive-bg-hover) hover:text-(--dsw-alias-label-primary) focus-visible:outline-2 focus-visible:outline-(--dsw-alias-state-business-primary) disabled:cursor-default",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconCloseOutlineRegular, { size: 11 })
		})]
	}, name_1));
	let t7;
	if ($[3] !== adding || $[4] !== commit || $[5] !== describedBy || $[6] !== disabled || $[7] !== draft || $[8] !== hasError || $[9] !== id || $[10] !== items || $[11] !== t) {
		t7 = adding ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
			ref: inputRef,
			id,
			type: "text",
			value: draft,
			disabled,
			autoComplete: "off",
			spellCheck: false,
			"aria-invalid": hasError,
			"aria-describedby": describedBy,
			placeholder: t("settingAdministratorsPlaceholder"),
			onChange: (event) => {
				const nextValue = event.target.value;
				if (/[,\s]$/.test(nextValue)) {
					commit(nextValue, true);
					return;
				}
				setDraft(nextValue);
				setDraftError(false);
			},
			onKeyDown: (event_0) => {
				if (event_0.key === "Enter" || event_0.key === ",") {
					event_0.preventDefault();
					commit(draft, false);
				} else if (event_0.key === "Escape") {
					event_0.preventDefault();
					setDraft("");
					setDraftError(false);
					setAdding(false);
				}
			},
			onBlur: () => {
				commit(draft, false);
			},
			className: `h-7 w-44 rounded-lg border bg-(--dsw-alias-bg-layer-1) px-2.5 font-[inherit] text-xs text-(--dsw-alias-label-primary) outline-none placeholder:text-(--dsw-alias-label-tertiary) ${hasError ? "border-(--dsw-alias-state-error-primary)" : "border-(--dsw-alias-state-business-primary)"}`
		}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
			id,
			type: "button",
			disabled: disabled || items.length >= 100,
			onClick: () => setAdding(true),
			className: "inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-dashed border-(--dsw-alias-border-l2) bg-transparent px-2.5 font-[inherit] text-xs text-(--dsw-alias-label-secondary) outline-none transition-colors hover:border-(--dsw-alias-border-l1) hover:bg-(--dsw-alias-interactive-bg-hover) hover:text-(--dsw-alias-label-primary) focus-visible:outline-2 focus-visible:outline-(--dsw-alias-state-business-primary) disabled:cursor-default disabled:opacity-50",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconPlusOutlineRegular, { size: 12 }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("settingAdministratorsAdd") })]
		});
		$[3] = adding;
		$[4] = commit;
		$[5] = describedBy;
		$[6] = disabled;
		$[7] = draft;
		$[8] = hasError;
		$[9] = id;
		$[10] = items;
		$[11] = t;
		$[12] = t7;
	} else t7 = $[12];
	let t8;
	if ($[13] !== describedBy || $[14] !== t6 || $[15] !== t7) {
		t8 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: t5,
			"aria-describedby": describedBy,
			children: [t6, t7]
		});
		$[13] = describedBy;
		$[14] = t6;
		$[15] = t7;
		$[16] = t8;
	} else t8 = $[16];
	let t9;
	if ($[17] !== hasError || $[18] !== t) {
		t9 = hasError && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			className: "m-0 text-xs text-(--dsw-alias-state-error-primary)",
			children: t("settingAdministratorsInvalid")
		});
		$[17] = hasError;
		$[18] = t;
		$[19] = t9;
	} else t9 = $[19];
	let t10;
	if ($[20] !== t8 || $[21] !== t9) {
		t10 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: t4,
			children: [t8, t9]
		});
		$[20] = t8;
		$[21] = t9;
		$[22] = t10;
	} else t10 = $[22];
	return t10;
}
function _temp3$7(name_0) {
	return name_0.toLowerCase();
}
function _temp2$13(token) {
	return token.trim();
}
function _temp$18(name) {
	return name.trim();
}
// src/client/store/setting.ts
const GROUPS = {
	execution: [
		"maxWorkers",
		"backgroundLimitMinutes",
		"autoMerge",
		"autoMergeMaxLines"
	],
	delivery: ["deliveryMaxAttempts", "deliveryRetryCeilingSeconds"]
};
const LIMITS = {
	maxWorkers: {
		min: 1,
		max: 16
	},
	backgroundLimitMinutes: {
		min: 1,
		max: 1440
	},
	autoMergeMaxLines: {
		min: 1,
		max: 1e4
	},
	deliveryMaxAttempts: {
		min: 1,
		max: 20
	},
	deliveryRetryCeilingSeconds: {
		min: 2,
		max: 3600
	}
};
const INFERRED_MODES = [
	"off",
	"observe",
	"auto"
];
function administratorSignature(administrators) {
	return [...new Set(administrators.join(",").split(/[,\s]+/).filter(Boolean).map((name) => name.toLowerCase()))].sort().join(",");
}
function validSettings(settings) {
	return Array.isArray(settings.administrators) && settings.administrators.length <= 100 && settings.administrators.every((name) => typeof name === "string" && /^[a-z0-9][\w.-]{0,254}$/i.test(name.trim())) && INFERRED_MODES.includes(settings.inferred) && typeof settings.autoMerge === "boolean" && typeof settings.autoArchiveWorkers === "boolean" && Object.entries(LIMITS).every(([key, limits]) => {
		const value = settings[key];
		return Number.isInteger(value) && value >= limits.min && value <= limits.max;
	});
}
// src/client/pages/setting/components/general.tsx
const INFERRED_COPY = {
	off: {
		label: "settingInferredOff",
		description: "settingInferredOffDesc"
	},
	observe: {
		label: "settingInferredObserve",
		description: "settingInferredObserveDesc"
	},
	auto: {
		label: "settingInferredAuto",
		description: "settingInferredAutoDesc"
	}
};
function General(t0) {
	const $ = (0, react_compiler_runtime.c)(145);
	const { value, baseline, pending, failed, onChange, onDiscard, onSave } = t0;
	const { t } = useTranslation();
	const id = (0, react.useId)();
	const [policyOpen, setPolicyOpen] = (0, react.useState)(false);
	let names;
	let t1;
	if ($[0] !== value.administrators) {
		names = value.administrators.map(_temp$17).filter(Boolean);
		t1 = names.length <= 100 && names.every(isValidAdministrator);
		$[0] = value.administrators;
		$[1] = names;
		$[2] = t1;
	} else {
		names = $[1];
		t1 = $[2];
	}
	const valid = t1;
	let t2;
	if ($[3] !== baseline.administrators || $[4] !== baseline.autoArchiveWorkers || $[5] !== baseline.inferred || $[6] !== value.administrators || $[7] !== value.autoArchiveWorkers || $[8] !== value.inferred) {
		t2 = administratorSignature(value.administrators) !== administratorSignature(baseline.administrators) || value.inferred !== baseline.inferred || value.autoArchiveWorkers !== baseline.autoArchiveWorkers;
		$[3] = baseline.administrators;
		$[4] = baseline.autoArchiveWorkers;
		$[5] = baseline.inferred;
		$[6] = value.administrators;
		$[7] = value.autoArchiveWorkers;
		$[8] = value.inferred;
		$[9] = t2;
	} else t2 = $[9];
	const dirty = t2;
	let t3;
	if ($[10] !== t) {
		t3 = INFERRED_MODES.map((mode) => ({
			id: mode,
			label: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				className: "flex max-w-64 flex-col gap-0.5 py-0.5",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "text-[13px] leading-[18px] font-normal text-(--dsw-alias-label-primary)",
					children: t(INFERRED_COPY[mode].label)
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "text-[11px] leading-4 whitespace-normal text-(--dsw-alias-label-tertiary)",
					children: t(INFERRED_COPY[mode].description)
				})]
			})
		}));
		$[10] = t;
		$[11] = t3;
	} else t3 = $[11];
	const inferredItems = t3;
	const t4 = `${id}-title`;
	let t5;
	if ($[12] !== dirty || $[13] !== names || $[14] !== onSave || $[15] !== pending || $[16] !== valid || $[17] !== value.autoArchiveWorkers || $[18] !== value.inferred) {
		t5 = (event) => {
			event.preventDefault();
			if (dirty && valid && !pending) onSave({
				administrators: names,
				inferred: value.inferred,
				autoArchiveWorkers: value.autoArchiveWorkers
			});
		};
		$[12] = dirty;
		$[13] = names;
		$[14] = onSave;
		$[15] = pending;
		$[16] = valid;
		$[17] = value.autoArchiveWorkers;
		$[18] = value.inferred;
		$[19] = t5;
	} else t5 = $[19];
	const t6 = `${id}-title`;
	let t7;
	if ($[20] !== t) {
		t7 = t("settingGeneral");
		$[20] = t;
		$[21] = t7;
	} else t7 = $[21];
	let t8;
	if ($[22] !== t6 || $[23] !== t7) {
		t8 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
			id: t6,
			className: "m-0 text-sm font-medium text-(--dsw-alias-label-primary)",
			children: t7
		});
		$[22] = t6;
		$[23] = t7;
		$[24] = t8;
	} else t8 = $[24];
	let t9;
	if ($[25] !== t) {
		t9 = t("settingGeneralDescription");
		$[25] = t;
		$[26] = t9;
	} else t9 = $[26];
	let t10;
	if ($[27] !== t9) {
		t10 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "m-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-secondary)",
			children: t9
		});
		$[27] = t9;
		$[28] = t10;
	} else t10 = $[28];
	let t11;
	if ($[29] !== t10 || $[30] !== t8) {
		t11 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
			className: "px-5 py-4",
			children: [t8, t10]
		});
		$[29] = t10;
		$[30] = t8;
		$[31] = t11;
	} else t11 = $[31];
	let t12;
	if ($[32] !== t) {
		t12 = t("settingAdministrators");
		$[32] = t;
		$[33] = t12;
	} else t12 = $[33];
	let t13;
	if ($[34] !== t12) {
		t13 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", {
			className: "m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)",
			children: t12
		});
		$[34] = t12;
		$[35] = t13;
	} else t13 = $[35];
	const t14 = `${id}-help`;
	let t15;
	if ($[36] !== t) {
		t15 = t("settingAdministratorsHelp");
		$[36] = t;
		$[37] = t15;
	} else t15 = $[37];
	let t16;
	if ($[38] !== t14 || $[39] !== t15) {
		t16 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			id: t14,
			className: "m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)",
			children: t15
		});
		$[38] = t14;
		$[39] = t15;
		$[40] = t16;
	} else t16 = $[40];
	let t17;
	if ($[41] !== t13 || $[42] !== t16) {
		t17 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "min-w-0",
			children: [t13, t16]
		});
		$[41] = t13;
		$[42] = t16;
		$[43] = t17;
	} else t17 = $[43];
	const t18 = `${id}-administrators`;
	const t19 = !valid;
	const t20 = `${id}-help`;
	let t21;
	if ($[44] !== onChange) {
		t21 = (administrators) => onChange({ administrators });
		$[44] = onChange;
		$[45] = t21;
	} else t21 = $[45];
	let t22;
	if ($[46] !== pending || $[47] !== t18 || $[48] !== t19 || $[49] !== t20 || $[50] !== t21 || $[51] !== value.administrators) {
		t22 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(AdministratorsInput, {
			id: t18,
			value: value.administrators,
			disabled: pending,
			invalid: t19,
			describedBy: t20,
			onChange: t21
		});
		$[46] = pending;
		$[47] = t18;
		$[48] = t19;
		$[49] = t20;
		$[50] = t21;
		$[51] = value.administrators;
		$[52] = t22;
	} else t22 = $[52];
	let t23;
	if ($[53] !== failed || $[54] !== t) {
		t23 = failed && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			className: "m-0 text-xs text-(--dsw-alias-state-error-primary)",
			children: t("settingGeneralSaveFailed")
		});
		$[53] = failed;
		$[54] = t;
		$[55] = t23;
	} else t23 = $[55];
	let t24;
	if ($[56] !== t17 || $[57] !== t22 || $[58] !== t23) {
		t24 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-col gap-2.5 border-t border-(--dsw-alias-border-l3) px-5 py-4",
			children: [
				t17,
				t22,
				t23
			]
		});
		$[56] = t17;
		$[57] = t22;
		$[58] = t23;
		$[59] = t24;
	} else t24 = $[59];
	let t25;
	if ($[60] !== t) {
		t25 = t("settingInferred");
		$[60] = t;
		$[61] = t25;
	} else t25 = $[61];
	let t26;
	if ($[62] !== t25) {
		t26 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", {
			className: "m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)",
			children: t25
		});
		$[62] = t25;
		$[63] = t26;
	} else t26 = $[63];
	let t27;
	if ($[64] !== t) {
		t27 = t("settingInferredHelp");
		$[64] = t;
		$[65] = t27;
	} else t27 = $[65];
	let t28;
	if ($[66] !== t27) {
		t28 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)",
			children: t27
		});
		$[66] = t27;
		$[67] = t28;
	} else t28 = $[67];
	let t29;
	if ($[68] !== t26 || $[69] !== t28) {
		t29 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "min-w-0 flex-1 basis-56",
			children: [t26, t28]
		});
		$[68] = t26;
		$[69] = t28;
		$[70] = t29;
	} else t29 = $[70];
	let t30;
	if ($[71] === Symbol.for("react.memo_cache_sentinel")) {
		t30 = () => setPolicyOpen(false);
		$[71] = t30;
	} else t30 = $[71];
	const t31 = value.inferred;
	let t32;
	if ($[72] !== onChange) {
		t32 = (mode_0) => {
			setPolicyOpen(false);
			onChange({ inferred: mode_0 });
		};
		$[72] = onChange;
		$[73] = t32;
	} else t32 = $[73];
	let t33;
	if ($[74] !== t) {
		t33 = t("settingInferred");
		$[74] = t;
		$[75] = t33;
	} else t33 = $[75];
	let t34;
	if ($[76] === Symbol.for("react.memo_cache_sentinel")) {
		t34 = () => setPolicyOpen(_temp2$12);
		$[76] = t34;
	} else t34 = $[76];
	const t35 = INFERRED_COPY[value.inferred];
	let t36;
	if ($[77] !== t || $[78] !== t35.label) {
		t36 = t(t35.label);
		$[77] = t;
		$[78] = t35.label;
		$[79] = t36;
	} else t36 = $[79];
	let t37;
	if ($[80] !== t36) {
		t37 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "truncate",
			children: t36
		});
		$[80] = t36;
		$[81] = t37;
	} else t37 = $[81];
	const t38 = `flex-none translate-y-[0.5px] text-(--dsw-alias-label-tertiary) transition-transform duration-120 ${policyOpen ? "rotate-180" : ""}`;
	let t39;
	if ($[82] !== t38) {
		t39 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconChevronDownOutlineRegular, {
			size: 15,
			className: t38
		});
		$[82] = t38;
		$[83] = t39;
	} else t39 = $[83];
	let t40;
	if ($[84] !== pending || $[85] !== policyOpen || $[86] !== t33 || $[87] !== t37 || $[88] !== t39) {
		t40 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
			type: "button",
			disabled: pending,
			"aria-haspopup": "menu",
			"aria-expanded": policyOpen,
			"aria-label": t33,
			onClick: t34,
			className: "inline-flex h-8 min-w-0 cursor-pointer items-center gap-1.5 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2) pr-2 pl-2.5 text-xs leading-4 font-normal text-(--dsw-alias-label-primary) outline-none transition-colors hover:bg-(--dsw-alias-interactive-bg-hover) aria-[expanded=true]:bg-(--dsw-alias-interactive-bg-hover) focus-visible:ring-2 focus-visible:ring-(--dsw-alias-state-business-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)",
			children: [t37, t39]
		});
		$[84] = pending;
		$[85] = policyOpen;
		$[86] = t33;
		$[87] = t37;
		$[88] = t39;
		$[89] = t40;
	} else t40 = $[89];
	let t41;
	if ($[90] !== inferredItems || $[91] !== policyOpen || $[92] !== t32 || $[93] !== t40 || $[94] !== value.inferred) {
		t41 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Menu, {
			open: policyOpen,
			onClose: t30,
			items: inferredItems,
			selectedId: t31,
			onSelect: t32,
			align: "end",
			side: "bottom",
			portal: true,
			anchor: t40
		});
		$[90] = inferredItems;
		$[91] = policyOpen;
		$[92] = t32;
		$[93] = t40;
		$[94] = value.inferred;
		$[95] = t41;
	} else t41 = $[95];
	let t42;
	if ($[96] !== t29 || $[97] !== t41) {
		t42 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-wrap items-center justify-between gap-4 border-t border-(--dsw-alias-border-l3) px-5 py-4",
			children: [t29, t41]
		});
		$[96] = t29;
		$[97] = t41;
		$[98] = t42;
	} else t42 = $[98];
	let t43;
	if ($[99] !== t) {
		t43 = t("settingAutoArchiveWorkers");
		$[99] = t;
		$[100] = t43;
	} else t43 = $[100];
	let t44;
	if ($[101] !== t43) {
		t44 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", {
			className: "m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)",
			children: t43
		});
		$[101] = t43;
		$[102] = t44;
	} else t44 = $[102];
	let t45;
	if ($[103] !== t) {
		t45 = t("settingAutoArchiveWorkersHelp");
		$[103] = t;
		$[104] = t45;
	} else t45 = $[104];
	let t46;
	if ($[105] !== t45) {
		t46 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)",
			children: t45
		});
		$[105] = t45;
		$[106] = t46;
	} else t46 = $[106];
	let t47;
	if ($[107] !== t44 || $[108] !== t46) {
		t47 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "min-w-0",
			children: [t44, t46]
		});
		$[107] = t44;
		$[108] = t46;
		$[109] = t47;
	} else t47 = $[109];
	const t48 = value.autoArchiveWorkers;
	let t49;
	if ($[110] !== t) {
		t49 = t("settingAutoArchiveWorkers");
		$[110] = t;
		$[111] = t49;
	} else t49 = $[111];
	let t50;
	if ($[112] !== onChange) {
		t50 = (autoArchiveWorkers) => onChange({ autoArchiveWorkers });
		$[112] = onChange;
		$[113] = t50;
	} else t50 = $[113];
	let t51;
	if ($[114] !== pending || $[115] !== t49 || $[116] !== t50 || $[117] !== value.autoArchiveWorkers) {
		t51 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Switch, {
			disabled: pending,
			checked: t48,
			label: t49,
			onChange: t50
		});
		$[114] = pending;
		$[115] = t49;
		$[116] = t50;
		$[117] = value.autoArchiveWorkers;
		$[118] = t51;
	} else t51 = $[118];
	let t52;
	if ($[119] !== t47 || $[120] !== t51) {
		t52 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex items-center justify-between gap-4 border-t border-(--dsw-alias-border-l3) px-5 py-4",
			children: [t47, t51]
		});
		$[119] = t47;
		$[120] = t51;
		$[121] = t52;
	} else t52 = $[121];
	const t53 = pending || !dirty;
	let t54;
	if ($[122] !== t) {
		t54 = t("settingDiscard");
		$[122] = t;
		$[123] = t54;
	} else t54 = $[123];
	let t55;
	if ($[124] !== onDiscard || $[125] !== t53 || $[126] !== t54) {
		t55 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
			type: "button",
			size: "sm",
			variant: "ghost",
			disabled: t53,
			onClick: onDiscard,
			children: t54
		});
		$[124] = onDiscard;
		$[125] = t53;
		$[126] = t54;
		$[127] = t55;
	} else t55 = $[127];
	const t56 = pending || !dirty || !valid;
	const t57 = pending ? "channelSaving" : "settingSave";
	let t58;
	if ($[128] !== t || $[129] !== t57) {
		t58 = t(t57);
		$[128] = t;
		$[129] = t57;
		$[130] = t58;
	} else t58 = $[130];
	let t59;
	if ($[131] !== t56 || $[132] !== t58) {
		t59 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
			type: "submit",
			size: "sm",
			variant: "primary",
			disabled: t56,
			children: t58
		});
		$[131] = t56;
		$[132] = t58;
		$[133] = t59;
	} else t59 = $[133];
	let t60;
	if ($[134] !== t55 || $[135] !== t59) {
		t60 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("footer", {
			className: "flex items-center justify-end gap-2 border-t border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-5 py-3",
			children: [t55, t59]
		});
		$[134] = t55;
		$[135] = t59;
		$[136] = t60;
	} else t60 = $[136];
	let t61;
	if ($[137] !== t11 || $[138] !== t24 || $[139] !== t4 || $[140] !== t42 || $[141] !== t5 || $[142] !== t52 || $[143] !== t60) {
		t61 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
			className: "overflow-hidden rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)",
			"aria-labelledby": t4,
			onSubmit: t5,
			children: [
				t11,
				t24,
				t42,
				t52,
				t60
			]
		});
		$[137] = t11;
		$[138] = t24;
		$[139] = t4;
		$[140] = t42;
		$[141] = t5;
		$[142] = t52;
		$[143] = t60;
		$[144] = t61;
	} else t61 = $[144];
	return t61;
}
function _temp2$12(open) {
	return !open;
}
function _temp$17(name) {
	return name.trim();
}
// src/utils/repository.ts
function parseGitRemote(value, site) {
	const invalid = () => /* @__PURE__ */ new Error("invalid_repository_remote");
	if (typeof value !== "string" || !value || value !== value.trim() || /[\s\\%]/.test(value)) throw invalid();
	const scp = /^git@([^/:]+):(.+)$/.exec(value);
	let url;
	try {
		url = new URL(scp ? `ssh://git@${scp[1]}/${scp[2]}` : value);
	} catch {
		throw invalid();
	}
	if (![
		"http:",
		"https:",
		"ssh:"
	].includes(url.protocol) || !url.hostname || url.password || url.search || url.hash) throw invalid();
	if (url.protocol === "ssh:" ? url.username !== "git" || Boolean(url.port) : Boolean(url.username) || url.hostname === "github.com" && (url.protocol !== "https:" || Boolean(url.port))) throw invalid();
	const segments = (scp ? scp[2] : value.slice(value.indexOf("://") + 3).replace(/^[^/]+\//, "")).replace(/\/$/, "").replace(/\.git$/, "").split("/");
	if (segments.length < 2 || !segments.every((segment) => /^\w[\w.-]*$/.test(segment) && !segment.endsWith(".") && !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(segment))) throw invalid();
	const owner = segments.slice(0, -1).join("/");
	const name = segments.at(-1);
	const webUrl = `${webProtocol(site, url.host, url.protocol)}//${url.host}/${segments.join("/")}`;
	return {
		host: url.host,
		owner,
		name,
		remoteUrl: url.protocol === "ssh:" ? `git@${url.hostname}:${segments.join("/")}.git` : `${webUrl}.git`,
		webUrl
	};
}
/** ssh 远端没有网页协议，按渠道配置的站点协议归一；站点不是同一台主机时退回 https。 */
function webProtocol(site, host, protocol) {
	if (protocol !== "ssh:" || !site) return protocol;
	try {
		const configured = new URL(site);
		return configured.host === host && configured.protocol === "http:" ? "http:" : "https:";
	} catch {
		return "https:";
	}
}
function parseRepositoryRemote(value, gitlabHost = "https://gitlab.com") {
	const invalid = () => /* @__PURE__ */ new Error("invalid_repository_remote");
	let configured;
	try {
		configured = new URL(gitlabHost);
	} catch {
		throw invalid();
	}
	if (!["http:", "https:"].includes(configured.protocol) || configured.username || configured.password || configured.pathname !== "/" || configured.search || configured.hash) throw invalid();
	const remote = parseGitRemote(value, gitlabHost);
	const platform = remote.host === "github.com" ? "github" : remote.host === configured.host ? "gitlab" : null;
	if (!platform || platform === "github" && remote.owner.includes("/")) throw invalid();
	return {
		...remote,
		platform,
		defaultName: `${platform}/${remote.name}`
	};
}
// src/client/pages/setting/components/add-repository.tsx
function AddRepository() {
	const { t } = useTranslation();
	const client = (0, _tanstack_react_query.useQueryClient)();
	const channels = (0, _tanstack_react_query.useQuery)({
		queryKey: keys.channel,
		queryFn: () => getApiSupermeshChannel()
	});
	const addRepository = (0, _tanstack_react_query.useMutation)({
		mutationFn: (input) => postApiSupermeshRepository(input),
		onSettled: () => client.invalidateQueries({ queryKey: keys.project })
	});
	const gitlabHost = channels.data?.find((channel) => channel.id === "gitlab")?.host ?? "https://gitlab.com";
	const [open, setOpen] = (0, react.useState)(false);
	const [remote, setRemote] = (0, react.useState)("");
	const [name, setName] = (0, react.useState)(null);
	const [error, setError] = (0, react.useState)("");
	const [notice, setNotice] = (0, react.useState)("");
	const pending = (0, react.useRef)(false);
	const id = (0, react.useId)();
	const saving = addRepository.isPending;
	let repository = null;
	try {
		if (remote.trim()) repository = parseRepositoryRemote(remote.trim(), gitlabHost);
	} catch {}
	const workspaceName = name ?? repository?.defaultName ?? "";
	function close() {
		if (!pending.current) setOpen(false);
	}
	async function save() {
		if (!repository || !workspaceName.trim() || pending.current) return;
		pending.current = true;
		setError("");
		try {
			const result = await addRepository.mutateAsync({
				remoteUrl: remote.trim(),
				name: workspaceName.trim()
			});
			if (!result || !("project" in result)) throw new Error(t("settingRepositoryAddFailed"));
			setOpen(false);
			setRemote("");
			setName(null);
			setNotice(t("settingRepositoryCreated"));
		} catch (reason) {
			setError(reason instanceof Error ? reason.message : t("settingRepositoryAddFailed"));
		} finally {
			pending.current = false;
		}
	}
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
			size: "sm",
			variant: "primary",
			icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconPlusOutlineRegular, { size: 14 }),
			onClick: () => {
				setNotice("");
				setError("");
				setOpen(true);
			},
			children: t("settingAddRepository")
		}),
		notice && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			role: "status",
			className: "text-xs text-(--dsw-alias-label-secondary)",
			children: notice
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Modal, {
			open,
			onClose: close,
			title: t("settingAddRepository"),
			closeLabel: t("channelCancel"),
			description: t("settingAddRepositoryHelp"),
			footer: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
				variant: "outline",
				disabled: saving,
				onClick: close,
				children: t("channelCancel")
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
				variant: "primary",
				disabled: saving || !repository || !workspaceName.trim(),
				onClick: () => void save(),
				children: t(saving ? "settingAddingRepository" : "settingAddRepository")
			})] }),
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "flex min-w-0 flex-col gap-4",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "flex flex-col gap-2",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
								htmlFor: `${id}-remote`,
								className: "text-xs font-medium",
								children: t("settingRemoteUrl")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
								id: `${id}-remote`,
								value: remote,
								onChange: (event) => {
									setRemote(event.currentTarget.value);
									setError("");
								},
								disabled: saving,
								placeholder: "https://github.com/owner/repository.git",
								autoComplete: "off",
								spellCheck: false,
								"aria-invalid": Boolean(remote.trim()) && !repository,
								"aria-describedby": `${id}-remote-help`
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								id: `${id}-remote-help`,
								className: "m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)",
								children: t("settingRepositoryRemoteHelp")
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "flex flex-col gap-2",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
								htmlFor: `${id}-name`,
								className: "text-xs font-medium",
								children: t("settingWorkspaceName")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
								id: `${id}-name`,
								value: workspaceName,
								onChange: (event_0) => {
									setName(event_0.currentTarget.value);
									setError("");
								},
								disabled: saving,
								maxLength: 120,
								"aria-describedby": `${id}-name-help`
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								id: `${id}-name-help`,
								className: "m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)",
								children: t("settingRepositoryNameHelp")
							})
						]
					}),
					error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						role: "alert",
						className: "m-0 break-words text-xs text-(--dsw-alias-state-error-primary)",
						children: error
					})
				]
			})
		})
	] });
}
// src/client/pages/setting/components/projects.tsx
const COLLECTION_REASONS = {
	repository_mismatch: "settingCollectionReasonRepositoryMismatch",
	invalid_channel_host: "settingCollectionReasonInvalidHost",
	not_logged_in: "settingCollectionReasonNotLoggedIn",
	forbidden: "settingCollectionReasonForbidden",
	not_found: "settingCollectionReasonNotFound",
	rate_limited: "settingCollectionReasonRateLimited",
	channel_disabled: "settingCollectionReasonChannelDisabled",
	unknown_repository: "settingCollectionReasonUnknownRepository",
	account_mismatch: "settingCollectionReasonAccountMismatch",
	environment_identity_changed: "settingCollectionReasonIdentityChanged",
	invalid_response: "settingCollectionReasonInvalidResponse",
	remote_rejected: "settingCollectionReasonRemoteRejected"
};
function collectionReason(t, code) {
	if (code.startsWith("transport_unknown")) return t("settingCollectionReasonTransport");
	const key = COLLECTION_REASONS[code];
	return key ? t(key) : code;
}
function transient(code) {
	return code.startsWith("transport_unknown") || code === "interrupted";
}
function collectionFailure(collection) {
	if (collection.ok) return [];
	const reasons = collection.reasons.filter((code) => !transient(code));
	return [...new Set(reasons)];
}
function Projects({ onNotice }) {
	const { t } = useTranslation();
	const client = (0, _tanstack_react_query.useQueryClient)();
	const projects = (0, _tanstack_react_query.useQuery)({
		queryKey: keys.project,
		queryFn: () => getApiSupermeshProject()
	});
	const channels = (0, _tanstack_react_query.useQuery)({
		queryKey: keys.channel,
		queryFn: () => getApiSupermeshChannel()
	});
	const toggleProject = (0, _tanstack_react_query.useMutation)({
		mutationFn: (input) => patchApiSupermeshProjectId({ id: encodeURIComponent(input.id) }, { enabled: input.enabled }),
		onSettled: () => client.invalidateQueries({ queryKey: keys.project })
	});
	const refreshProject = (0, _tanstack_react_query.useMutation)({
		mutationFn: () => postApiSupermeshProject(),
		onSettled: () => client.invalidateQueries({ queryKey: keys.project })
	});
	const gitlabHost = channels.data?.find((channel) => channel.id === "gitlab")?.host ?? "https://gitlab.com";
	const [refreshedAt, setRefreshedAt] = (0, react.useState)(null);
	const [error, setError] = (0, react.useState)("");
	const saving = toggleProject.isPending;
	const refreshing = refreshProject.isPending;
	const toggle = async (projectId, enabled) => {
		onNotice(null);
		setError("");
		try {
			const updated = await toggleProject.mutateAsync({
				id: projectId,
				enabled
			});
			if (!updated || updated.id !== projectId) throw new Error(updated && "message" in updated && typeof updated.message === "string" ? updated.message : "项目设置保存失败");
			onNotice("project");
		} catch (reason) {
			setError(reason instanceof Error ? reason.message : "项目设置保存失败");
		}
	};
	const refresh = async () => {
		onNotice(null);
		setError("");
		try {
			await refreshProject.mutateAsync();
			setRefreshedAt((/* @__PURE__ */ new Date()).toISOString());
			onNotice("refreshed");
		} catch (reason_0) {
			setError(reason_0 instanceof Error ? reason_0.message : "项目发现失败");
		}
	};
	const id = (0, react.useId)();
	const [query, setQuery] = (0, react.useState)("");
	const normalized = query.trim().toLocaleLowerCase();
	const candidates = (projects.data ?? []).filter((project) => project.remoteUrl && project.available !== false).map((project_0) => {
		let repository = null;
		try {
			repository = parseRepositoryRemote(project_0.remoteUrl, gitlabHost);
		} catch {}
		return {
			...project_0,
			repository
		};
	}).filter((project_1) => project_1.repository);
	const visible = candidates.filter((project_2) => !normalized || [
		project_2.name,
		project_2.repository.platform,
		project_2.repository.owner,
		project_2.repository.name
	].join(" ").toLocaleLowerCase().includes(normalized));
	const enabled_0 = candidates.filter((project_3) => Boolean(project_3.enabled)).length;
	const loadError = projects.error ?? channels.error;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
		className: "overflow-hidden rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)",
		"aria-labelledby": id,
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
				className: "flex flex-wrap items-start justify-between gap-3 px-5 py-4",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "min-w-0",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center gap-2",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
							id,
							className: "m-0 text-sm font-medium text-(--dsw-alias-label-primary)",
							children: t("settingProjects")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
							tone: "quiet",
							children: t("settingEnabledCount", {
								enabled: enabled_0,
								total: candidates.length
							})
						})]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: "m-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-secondary)",
						children: t("settingProjectsDescription")
					})]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap items-center gap-2",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(AddRepository, {}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
						size: "sm",
						variant: "outline",
						icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconRefreshOutlineRegular, { size: 14 }),
						disabled: refreshing || saving,
						onClick: () => void refresh(),
						children: t("settingRefresh")
					})]
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "flex flex-wrap items-center justify-between gap-3 border-t border-(--dsw-alias-border-l3) px-5 py-3",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
					type: "search",
					"aria-label": t("settingSearchProjects"),
					placeholder: t("settingSearchProjects"),
					value: query,
					onChange: (event) => setQuery(event.currentTarget.value),
					className: "min-w-44 flex-1 !text-xs @min-[620px]:max-w-xs"
				}), refreshedAt && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("time", {
					dateTime: refreshedAt,
					title: refreshedAt,
					className: "text-[11px] text-(--dsw-alias-label-tertiary)",
					children: [
						t("settingLastSynced"),
						" ",
						new Date(refreshedAt).toLocaleTimeString()
					]
				})]
			}),
			(error || loadError) && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				role: "alert",
				className: "m-0 px-5 pb-3 text-xs text-(--dsw-alias-state-error-primary)",
				children: error || loadError?.message
			}),
			projects.isLoading ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				role: "status",
				className: "m-0 border-t border-(--dsw-alias-border-l3) px-5 py-4 text-xs leading-5 text-(--dsw-alias-label-secondary)",
				children: "正在载入项目列表…"
			}) : visible.length ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
				className: "m-0 list-none p-0",
				children: visible.map((project_4) => {
					const failure = project_4.collection ? collectionFailure(project_4.collection) : [];
					const status = project_4.collection && (project_4.collection.ok || failure.length > 0) ? project_4.collection.ok ? t("settingCollectionOk", { time: new Date(project_4.collection.collectedAt).toLocaleTimeString() }) : t("settingCollectionFailed", {
						reasons: failure.map((code) => collectionReason(t, code)).join("、"),
						time: new Date(project_4.collection.collectedAt).toLocaleTimeString()
					}) : null;
					return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
						className: "flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-(--dsw-alias-border-l3) px-5 py-3.5",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "min-w-0 flex-1 basis-52",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "truncate text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)",
								children: project_4.name
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("a", {
								href: project_4.repository.webUrl,
								target: "_blank",
								rel: "noopener noreferrer",
								"aria-label": `${t("settingOpenRepository")} ${project_4.name}`,
								title: project_4.repository.webUrl,
								className: "mt-0.5 inline-flex max-w-full items-center gap-0.5 text-xs leading-4 text-(--dsw-alias-label-tertiary) no-underline transition-colors hover:text-(--dsw-alias-label-primary) focus-visible:rounded focus-visible:outline-2 focus-visible:outline-(--dsw-alias-state-business-primary)",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "truncate font-mono",
									children: `${project_4.repository.platform}:${project_4.repository.owner}/${project_4.repository.name}`
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconRightUpOutlineRegular, {
									size: 12,
									className: "shrink-0"
								})]
							})]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "flex shrink-0 items-center gap-3",
							children: [status && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								title: status,
								className: `max-w-72 truncate text-right text-xs leading-4 ${project_4.collection?.ok ? "text-(--dsw-alias-label-tertiary)" : "text-(--dsw-alias-state-error-primary)"}`,
								children: status
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Switch, {
								disabled: saving || refreshing || !project_4.remoteUrl && !project_4.enabled,
								checked: Boolean(project_4.enabled),
								label: t("settingSelectProject", { name: project_4.name }),
								onChange: (next) => void toggle(project_4.id, next)
							})]
						})]
					}, project_4.id);
				})
			}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Empty, {
				compact: true,
				className: "items-center !gap-2 border-t border-(--dsw-alias-border-l3) px-4 py-8 !text-center [&>p:first-of-type]:text-xs [&>p:first-of-type]:leading-4 [&>p:first-of-type]:font-medium [&>p:first-of-type]:text-(--dsw-alias-label-primary) [&>p:nth-of-type(2)]:text-(--dsw-alias-label-secondary)",
				title: t(normalized ? "settingNoMatchingProjects" : "settingNoProjects"),
				description: t(normalized ? "settingNoMatchingProjectsHelp" : "settingNoProjectsHelp"),
				children: normalized && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
					size: "sm",
					variant: "ghost",
					onClick: () => setQuery(""),
					children: t("settingClearSearch")
				})
			})
		]
	});
}
// src/client/pages/setting/components/runtime.tsx
const EXECUTION_FIELDS = [{
	key: "maxWorkers",
	label: "settingMaxWorkers",
	help: "settingMaxWorkersHelp",
	unit: "settingWorkersUnit"
}, {
	key: "backgroundLimitMinutes",
	label: "settingBackgroundLimit",
	help: "settingBackgroundLimitHelp",
	unit: "settingMinutesUnit"
}];
const AUTO_MERGE_LINES_FIELD = {
	key: "autoMergeMaxLines",
	label: "settingAutoMergeLines",
	help: "settingAutoMergeLinesHelp",
	unit: "settingLinesUnit"
};
const DELIVERY_FIELDS = [{
	key: "deliveryMaxAttempts",
	label: "settingDeliveryAttempts",
	help: "settingDeliveryAttemptsHelp",
	unit: "settingAttemptsUnit"
}, {
	key: "deliveryRetryCeilingSeconds",
	label: "settingRetryCeiling",
	help: "settingRetryCeilingHelp",
	unit: "settingSecondsUnit"
}];
function NumericControl(t0) {
	const $ = (0, react_compiler_runtime.c)(39);
	const { id, field, value, disabled, onChange } = t0;
	const { t } = useTranslation();
	const limits = LIMITS[field.key];
	let t1;
	if ($[0] !== limits.max || $[1] !== limits.min || $[2] !== value) {
		t1 = !Number.isInteger(value) || value < limits.min || value > limits.max;
		$[0] = limits.max;
		$[1] = limits.min;
		$[2] = value;
		$[3] = t1;
	} else t1 = $[3];
	const invalid = t1;
	let t2;
	if ($[4] !== limits.max || $[5] !== limits.min || $[6] !== t) {
		t2 = t("settingRange", {
			min: limits.min,
			max: limits.max
		});
		$[4] = limits.max;
		$[5] = limits.min;
		$[6] = t;
		$[7] = t2;
	} else t2 = $[7];
	const rangeText = t2;
	const t3 = `inline-flex h-8 w-28 items-center gap-2 rounded-lg border bg-(--dsw-alias-bg-layer-1) px-2.5 transition-colors focus-within:border-(--dsw-alias-state-business-primary) ${invalid && !disabled ? "border-(--dsw-alias-state-error-primary)" : "border-(--dsw-alias-border-l3)"} ${disabled ? "opacity-60" : ""}`;
	let t4;
	if ($[8] !== value) {
		t4 = Number.isFinite(value) ? value : "";
		$[8] = value;
		$[9] = t4;
	} else t4 = $[9];
	const t5 = invalid && !disabled ? `${id}-help ${id}-range` : `${id}-help`;
	const t6 = invalid && !disabled;
	let t7;
	if ($[10] !== onChange) {
		t7 = (event) => onChange(event.currentTarget.value === "" ? NaN : Number(event.currentTarget.value));
		$[10] = onChange;
		$[11] = t7;
	} else t7 = $[11];
	let t8;
	if ($[12] !== disabled || $[13] !== id || $[14] !== limits.max || $[15] !== limits.min || $[16] !== t4 || $[17] !== t5 || $[18] !== t6 || $[19] !== t7) {
		t8 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
			id,
			type: "number",
			min: limits.min,
			max: limits.max,
			step: 1,
			required: true,
			value: t4,
			"aria-describedby": t5,
			"aria-invalid": t6,
			disabled,
			onChange: t7,
			className: "min-w-0 flex-1 [appearance:textfield] border-0 bg-transparent p-0 text-left font-[inherit] text-xs tabular-nums text-(--dsw-alias-label-primary) outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
		});
		$[12] = disabled;
		$[13] = id;
		$[14] = limits.max;
		$[15] = limits.min;
		$[16] = t4;
		$[17] = t5;
		$[18] = t6;
		$[19] = t7;
		$[20] = t8;
	} else t8 = $[20];
	let t9;
	if ($[21] !== field.unit || $[22] !== t) {
		t9 = t(field.unit);
		$[21] = field.unit;
		$[22] = t;
		$[23] = t9;
	} else t9 = $[23];
	let t10;
	if ($[24] !== t9) {
		t10 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "shrink-0 text-xs text-(--dsw-alias-label-tertiary) select-none",
			children: t9
		});
		$[24] = t9;
		$[25] = t10;
	} else t10 = $[25];
	let t11;
	if ($[26] !== rangeText || $[27] !== t10 || $[28] !== t3 || $[29] !== t8) {
		t11 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			title: rangeText,
			className: t3,
			children: [t8, t10]
		});
		$[26] = rangeText;
		$[27] = t10;
		$[28] = t3;
		$[29] = t8;
		$[30] = t11;
	} else t11 = $[30];
	let t12;
	if ($[31] !== disabled || $[32] !== id || $[33] !== invalid || $[34] !== rangeText) {
		t12 = invalid && !disabled && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			id: `${id}-range`,
			role: "alert",
			className: "mt-1 text-[11px] text-(--dsw-alias-state-error-primary)",
			children: rangeText
		});
		$[31] = disabled;
		$[32] = id;
		$[33] = invalid;
		$[34] = rangeText;
		$[35] = t12;
	} else t12 = $[35];
	let t13;
	if ($[36] !== t11 || $[37] !== t12) {
		t13 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex shrink-0 flex-col items-end",
			children: [t11, t12]
		});
		$[36] = t11;
		$[37] = t12;
		$[38] = t13;
	} else t13 = $[38];
	return t13;
}
function Runtime(t0) {
	const $ = (0, react_compiler_runtime.c)(86);
	const { section, value, baseline, pending, failed, onChange, onDiscard, onSave } = t0;
	const { t } = useTranslation();
	const prefix = (0, react.useId)();
	const t1 = GROUPS[section];
	let t2;
	if ($[0] !== baseline || $[1] !== t1 || $[2] !== value) {
		let t3;
		if ($[4] !== baseline || $[5] !== value) {
			t3 = (key) => value[key] !== baseline[key];
			$[4] = baseline;
			$[5] = value;
			$[6] = t3;
		} else t3 = $[6];
		t2 = t1.some(t3);
		$[0] = baseline;
		$[1] = t1;
		$[2] = value;
		$[3] = t2;
	} else t2 = $[3];
	const dirty = t2;
	let t3;
	if ($[7] !== baseline || $[8] !== section || $[9] !== value) {
		let t4;
		if ($[11] !== value) {
			t4 = (key_0) => [key_0, value[key_0]];
			$[11] = value;
			$[12] = t4;
		} else t4 = $[12];
		t3 = validSettings({
			...baseline,
			...Object.fromEntries(GROUPS[section].map(t4)),
			administrators: value.administrators,
			autoArchiveWorkers: value.autoArchiveWorkers
		});
		$[7] = baseline;
		$[8] = section;
		$[9] = value;
		$[10] = t3;
	} else t3 = $[10];
	const valid = t3;
	const primaryFields = section === "execution" ? EXECUTION_FIELDS : DELIVERY_FIELDS;
	let t4;
	if ($[13] !== dirty || $[14] !== onSave || $[15] !== pending || $[16] !== section || $[17] !== valid || $[18] !== value) {
		t4 = (event) => {
			event.preventDefault();
			if (valid && dirty && !pending) onSave(Object.fromEntries(GROUPS[section].map((key_1) => [key_1, value[key_1]])));
		};
		$[13] = dirty;
		$[14] = onSave;
		$[15] = pending;
		$[16] = section;
		$[17] = valid;
		$[18] = value;
		$[19] = t4;
	} else t4 = $[19];
	const t5 = `${prefix}-runtime`;
	const t6 = `${prefix}-runtime`;
	const t7 = section === "execution" ? "settingExecution" : "settingDelivery";
	let t8;
	if ($[20] !== t || $[21] !== t7) {
		t8 = t(t7);
		$[20] = t;
		$[21] = t7;
		$[22] = t8;
	} else t8 = $[22];
	let t9;
	if ($[23] !== t6 || $[24] !== t8) {
		t9 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
			id: t6,
			className: "m-0 text-sm font-medium text-(--dsw-alias-label-primary)",
			children: t8
		});
		$[23] = t6;
		$[24] = t8;
		$[25] = t9;
	} else t9 = $[25];
	const t10 = section === "execution" ? "settingExecutionDescription" : "settingDeliveryDescription";
	let t11;
	if ($[26] !== t || $[27] !== t10) {
		t11 = t(t10);
		$[26] = t;
		$[27] = t10;
		$[28] = t11;
	} else t11 = $[28];
	let t12;
	if ($[29] !== t11) {
		t12 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "m-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-secondary)",
			children: t11
		});
		$[29] = t11;
		$[30] = t12;
	} else t12 = $[30];
	let t13;
	if ($[31] !== t12 || $[32] !== t9) {
		t13 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
			className: "px-5 py-4",
			children: [t9, t12]
		});
		$[31] = t12;
		$[32] = t9;
		$[33] = t13;
	} else t13 = $[33];
	let t14;
	if ($[34] !== onChange || $[35] !== pending || $[36] !== prefix || $[37] !== primaryFields || $[38] !== t || $[39] !== value) {
		let t15;
		if ($[41] !== onChange || $[42] !== pending || $[43] !== prefix || $[44] !== t || $[45] !== value) {
			t15 = (field) => {
				const id = `${prefix}-${field.key}`;
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap items-center justify-between gap-4 border-t border-(--dsw-alias-border-l3) px-5 py-4",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "min-w-0 flex-1 basis-52",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
							htmlFor: id,
							className: "text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)",
							children: t(field.label)
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							id: `${id}-help`,
							className: "m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)",
							children: t(field.help)
						})]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(NumericControl, {
						id,
						field,
						value: value[field.key],
						disabled: pending,
						onChange: (next) => onChange({ [field.key]: next })
					})]
				}, field.key);
			};
			$[41] = onChange;
			$[42] = pending;
			$[43] = prefix;
			$[44] = t;
			$[45] = value;
			$[46] = t15;
		} else t15 = $[46];
		t14 = primaryFields.map(t15);
		$[34] = onChange;
		$[35] = pending;
		$[36] = prefix;
		$[37] = primaryFields;
		$[38] = t;
		$[39] = value;
		$[40] = t14;
	} else t14 = $[40];
	let t15;
	if ($[47] !== onChange || $[48] !== pending || $[49] !== prefix || $[50] !== section || $[51] !== t || $[52] !== value.autoMerge || $[53] !== value.autoMergeMaxLines) {
		t15 = section === "execution" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "border-t border-(--dsw-alias-border-l3) px-5 py-4",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "flex items-center justify-between gap-4",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "min-w-0",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", {
						className: "m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)",
						children: t("settingAutoMerge")
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: "m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)",
						children: t("settingAutoMergeHelp")
					})]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Switch, {
					disabled: pending,
					checked: value.autoMerge,
					label: t("settingAutoMerge"),
					onChange: (autoMerge) => onChange({ autoMerge })
				})]
			}), value.autoMerge && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "mt-3 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-3.5 py-3",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "min-w-0 flex-1 basis-48",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
						htmlFor: `${prefix}-${AUTO_MERGE_LINES_FIELD.key}`,
						className: "text-xs leading-5 font-medium text-(--dsw-alias-label-primary)",
						children: t(AUTO_MERGE_LINES_FIELD.label)
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						id: `${prefix}-${AUTO_MERGE_LINES_FIELD.key}-help`,
						className: "m-0 text-[11px] leading-4 text-(--dsw-alias-label-secondary)",
						children: t(AUTO_MERGE_LINES_FIELD.help)
					})]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(NumericControl, {
					id: `${prefix}-${AUTO_MERGE_LINES_FIELD.key}`,
					field: AUTO_MERGE_LINES_FIELD,
					value: value.autoMergeMaxLines,
					disabled: pending,
					onChange: (next_0) => onChange({ autoMergeMaxLines: next_0 })
				})]
			})]
		});
		$[47] = onChange;
		$[48] = pending;
		$[49] = prefix;
		$[50] = section;
		$[51] = t;
		$[52] = value.autoMerge;
		$[53] = value.autoMergeMaxLines;
		$[54] = t15;
	} else t15 = $[54];
	let t16;
	if ($[55] !== failed || $[56] !== t) {
		t16 = failed && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			className: "m-0 px-5 pb-3 text-xs text-(--dsw-alias-state-error-primary)",
			children: t("settingSaveFailed")
		});
		$[55] = failed;
		$[56] = t;
		$[57] = t16;
	} else t16 = $[57];
	let t17;
	if ($[58] !== dirty || $[59] !== t || $[60] !== valid) {
		t17 = dirty && !valid && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "status",
			className: "m-0 mr-auto text-xs text-(--dsw-alias-state-error-primary)",
			children: t("settingInvalid")
		});
		$[58] = dirty;
		$[59] = t;
		$[60] = valid;
		$[61] = t17;
	} else t17 = $[61];
	const t18 = pending || !dirty;
	let t19;
	if ($[62] !== t) {
		t19 = t("settingDiscard");
		$[62] = t;
		$[63] = t19;
	} else t19 = $[63];
	let t20;
	if ($[64] !== onDiscard || $[65] !== t18 || $[66] !== t19) {
		t20 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
			type: "button",
			size: "sm",
			variant: "ghost",
			disabled: t18,
			onClick: onDiscard,
			children: t19
		});
		$[64] = onDiscard;
		$[65] = t18;
		$[66] = t19;
		$[67] = t20;
	} else t20 = $[67];
	const t21 = pending || !dirty || !valid;
	const t22 = pending ? "channelSaving" : "settingSave";
	let t23;
	if ($[68] !== t || $[69] !== t22) {
		t23 = t(t22);
		$[68] = t;
		$[69] = t22;
		$[70] = t23;
	} else t23 = $[70];
	let t24;
	if ($[71] !== t21 || $[72] !== t23) {
		t24 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
			type: "submit",
			size: "sm",
			variant: "primary",
			disabled: t21,
			children: t23
		});
		$[71] = t21;
		$[72] = t23;
		$[73] = t24;
	} else t24 = $[73];
	let t25;
	if ($[74] !== t17 || $[75] !== t20 || $[76] !== t24) {
		t25 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("footer", {
			className: "flex flex-wrap items-center justify-end gap-3 border-t border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-5 py-3",
			children: [
				t17,
				t20,
				t24
			]
		});
		$[74] = t17;
		$[75] = t20;
		$[76] = t24;
		$[77] = t25;
	} else t25 = $[77];
	let t26;
	if ($[78] !== t13 || $[79] !== t14 || $[80] !== t15 || $[81] !== t16 || $[82] !== t25 || $[83] !== t4 || $[84] !== t5) {
		t26 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
			className: "overflow-hidden rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)",
			onSubmit: t4,
			"aria-labelledby": t5,
			children: [
				t13,
				t14,
				t15,
				t16,
				t25
			]
		});
		$[78] = t13;
		$[79] = t14;
		$[80] = t15;
		$[81] = t16;
		$[82] = t25;
		$[83] = t4;
		$[84] = t5;
		$[85] = t26;
	} else t26 = $[85];
	return t26;
}
// src/client/pages/setting/page.tsx
const NUMERIC = [
	"maxWorkers",
	"backgroundLimitMinutes",
	"autoMerge",
	"autoMergeMaxLines",
	"autoArchiveWorkers",
	"deliveryMaxAttempts",
	"deliveryRetryCeilingSeconds"
];
function toRuntime(value) {
	const { administrators, inferred, maxWorkers, backgroundLimitMinutes, autoMerge, autoMergeMaxLines, autoArchiveWorkers, deliveryMaxAttempts, deliveryRetryCeilingSeconds } = value;
	return {
		administrators,
		inferred,
		maxWorkers,
		backgroundLimitMinutes,
		autoMerge,
		autoMergeMaxLines,
		autoArchiveWorkers,
		deliveryMaxAttempts,
		deliveryRetryCeilingSeconds
	};
}
function sameSettings(left, right) {
	return administratorSignature(left.administrators) === administratorSignature(right.administrators) && left.inferred === right.inferred && NUMERIC.every((key) => left[key] === right[key]);
}
function numbersValid(value) {
	return Object.entries(LIMITS).every(([key, limits]) => {
		const current = value[key];
		return Number.isInteger(current) && current >= limits.min && current <= limits.max;
	});
}
function Setting() {
	const $ = (0, react_compiler_runtime.c)(162);
	const { t } = useTranslation();
	const activeSection = useStore(_temp$16);
	const { setSettingSection } = useActions();
	let t0;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = {
			queryKey: keys.setting,
			queryFn: _temp2$11
		};
		$[0] = t0;
	} else t0 = $[0];
	const setting = (0, _tanstack_react_query.useQuery)(t0);
	const client = (0, _tanstack_react_query.useQueryClient)();
	let t1;
	if ($[1] !== client) {
		t1 = {
			mutationFn: _temp3$6,
			onSettled: () => client.invalidateQueries({ queryKey: keys.setting })
		};
		$[1] = client;
		$[2] = t1;
	} else t1 = $[2];
	const saveSetting = (0, _tanstack_react_query.useMutation)(t1);
	let t2;
	if ($[3] !== setting.data) {
		t2 = setting.data ? toRuntime(setting.data) : null;
		$[3] = setting.data;
		$[4] = t2;
	} else t2 = $[4];
	const baseline = t2;
	const [draft, setDraft] = (0, react.useState)(null);
	const [notice, setNotice] = (0, react.useState)(null);
	const [failed, setFailed] = (0, react.useState)(null);
	const previous = (0, react.useRef)(null);
	let t3;
	let t4;
	if ($[5] !== baseline) {
		t3 = () => {
			if (!baseline) return;
			const before = previous.current;
			previous.current = baseline;
			setDraft((current) => current === null || before === null || sameSettings(current, before) ? { ...baseline } : current);
		};
		t4 = [baseline];
		$[5] = baseline;
		$[6] = t3;
		$[7] = t4;
	} else {
		t3 = $[6];
		t4 = $[7];
	}
	(0, react.useEffect)(t3, t4);
	let t5;
	if ($[8] === Symbol.for("react.memo_cache_sentinel")) {
		t5 = () => {
			setNotice(null);
			setFailed(null);
		};
		$[8] = t5;
	} else t5 = $[8];
	let t6;
	if ($[9] !== activeSection) {
		t6 = [activeSection];
		$[9] = activeSection;
		$[10] = t6;
	} else t6 = $[10];
	(0, react.useEffect)(t5, t6);
	let t7;
	if ($[11] !== baseline?.autoMergeMaxLines) {
		t7 = (patch) => {
			setDraft((current_0) => current_0 && {
				...current_0,
				...patch,
				...patch.autoMerge === false && !numbersValid({
					...current_0,
					...patch,
					autoMergeMaxLines: current_0.autoMergeMaxLines
				}) ? { autoMergeMaxLines: baseline?.autoMergeMaxLines ?? current_0.autoMergeMaxLines } : {}
			});
			setNotice(null);
			setFailed(null);
		};
		$[11] = baseline?.autoMergeMaxLines;
		$[12] = t7;
	} else t7 = $[12];
	const change = t7;
	let t8;
	if ($[13] !== baseline) {
		t8 = (section) => {
			if (!baseline) return;
			setDraft((current_1) => current_1 && (section === "general" ? {
				...current_1,
				administrators: [...baseline.administrators],
				inferred: baseline.inferred,
				autoArchiveWorkers: baseline.autoArchiveWorkers
			} : {
				...current_1,
				...Object.fromEntries(GROUPS[section].map((key) => [key, baseline[key]]))
			}));
			setNotice(null);
			setFailed(null);
		};
		$[13] = baseline;
		$[14] = t8;
	} else t8 = $[14];
	const discard = t8;
	let t9;
	if ($[15] !== saveSetting) {
		t9 = async (patch_0, section_0) => {
			setNotice(null);
			setFailed(null);
			try {
				await saveSetting.mutateAsync(patch_0);
				setNotice("saved");
			} catch {
				setFailed(section_0);
			}
		};
		$[15] = saveSetting;
		$[16] = t9;
	} else t9 = $[16];
	const save = t9;
	let t10;
	if ($[17] !== baseline || $[18] !== draft) {
		t10 = (scope) => draft !== null && baseline !== null && GROUPS[scope].some((key_0) => draft[key_0] !== baseline[key_0]);
		$[17] = baseline;
		$[18] = draft;
		$[19] = t10;
	} else t10 = $[19];
	const dirtyOf = t10;
	let t11;
	if ($[20] !== baseline || $[21] !== draft) {
		t11 = draft !== null && baseline !== null && (administratorSignature(draft.administrators) !== administratorSignature(baseline.administrators) || draft.inferred !== baseline.inferred || draft.autoArchiveWorkers !== baseline.autoArchiveWorkers);
		$[20] = baseline;
		$[21] = draft;
		$[22] = t11;
	} else t11 = $[22];
	const generalDirty = t11;
	let t12;
	if ($[23] !== dirtyOf) {
		t12 = dirtyOf("execution");
		$[23] = dirtyOf;
		$[24] = t12;
	} else t12 = $[24];
	const executionDirty = t12;
	let t13;
	if ($[25] !== dirtyOf) {
		t13 = dirtyOf("delivery");
		$[25] = dirtyOf;
		$[26] = t13;
	} else t13 = $[26];
	const deliveryDirty = t13;
	const id = (0, react.useId)();
	let t14;
	let t15;
	let t16;
	let t17;
	let t18;
	let t19;
	let t20;
	let t21;
	let t22;
	let t23;
	let t24;
	if ($[27] !== activeSection || $[28] !== baseline || $[29] !== change || $[30] !== deliveryDirty || $[31] !== discard || $[32] !== draft || $[33] !== executionDirty || $[34] !== failed || $[35] !== generalDirty || $[36] !== id || $[37] !== notice || $[38] !== save || $[39] !== saveSetting || $[40] !== setSettingSection || $[41] !== setting.error || $[42] !== t) {
		const notices = {
			saved: "settingSaved",
			refreshed: "settingRefreshed",
			project: "settingProjectSaved"
		};
		let content;
		let t25;
		let t26;
		let t27;
		let t28;
		if ($[54] !== activeSection || $[55] !== baseline || $[56] !== change || $[57] !== deliveryDirty || $[58] !== discard || $[59] !== draft || $[60] !== executionDirty || $[61] !== failed || $[62] !== generalDirty || $[63] !== id || $[64] !== save || $[65] !== saveSetting || $[66] !== setSettingSection || $[67] !== setting.error || $[68] !== t) {
			const sections = [
				{
					value: "general",
					label: "settingGeneral",
					icon: _deepseek_ai_dsh_client_ui_primitives.IconSettingsOutlineRegular
				},
				{
					value: "projects",
					label: "settingProjects",
					icon: _deepseek_ai_dsh_client_ui_primitives.IconBranchOutlineRegular
				},
				{
					value: "agents",
					label: "settingAgents",
					icon: _deepseek_ai_dsh_client_ui_primitives.IconAgentPresetOutlineRegular
				},
				{
					value: "execution",
					label: "settingExecution",
					icon: _deepseek_ai_dsh_client_ui_primitives.IconSlidersTwoOutlineRegular
				},
				{
					value: "delivery",
					label: "settingDelivery",
					icon: _deepseek_ai_dsh_client_ui_primitives.IconSendOutlineRegular
				}
			];
			const dirty = {
				general: generalDirty,
				projects: false,
				agents: false,
				execution: executionDirty,
				delivery: deliveryDirty
			};
			if (activeSection === "projects") {
				let t29;
				if ($[78] === Symbol.for("react.memo_cache_sentinel")) {
					t29 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Projects, { onNotice: setNotice });
					$[78] = t29;
				} else t29 = $[78];
				content = t29;
			} else if (activeSection === "agents") {
				let t29;
				if ($[79] === Symbol.for("react.memo_cache_sentinel")) {
					t29 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Agents, {});
					$[79] = t29;
				} else t29 = $[79];
				content = t29;
			} else if (setting.error) {
				const t29 = setting.error.message || "设置加载失败";
				let t30;
				if ($[80] !== t29) {
					t30 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						role: "alert",
						className: "m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)",
						children: t29
					});
					$[80] = t29;
					$[81] = t30;
				} else t30 = $[81];
				content = t30;
			} else if (!draft || !baseline) {
				let t29;
				if ($[82] === Symbol.for("react.memo_cache_sentinel")) {
					t29 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						role: "status",
						className: "m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)",
						children: "正在载入设置…"
					});
					$[82] = t29;
				} else t29 = $[82];
				content = t29;
			} else {
				const t29 = failed === "general";
				let t30;
				if ($[83] !== discard) {
					t30 = () => discard("general");
					$[83] = discard;
					$[84] = t30;
				} else t30 = $[84];
				let t31;
				if ($[85] !== save) {
					t31 = (patch_1) => save(patch_1, "general");
					$[85] = save;
					$[86] = t31;
				} else t31 = $[86];
				let t32;
				if ($[87] !== baseline || $[88] !== change || $[89] !== draft || $[90] !== saveSetting.isPending || $[91] !== t29 || $[92] !== t30 || $[93] !== t31) {
					t32 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Case, {
						cond: "general",
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(General, {
							value: draft,
							baseline,
							pending: saveSetting.isPending,
							failed: t29,
							onChange: change,
							onDiscard: t30,
							onSave: t31
						})
					});
					$[87] = baseline;
					$[88] = change;
					$[89] = draft;
					$[90] = saveSetting.isPending;
					$[91] = t29;
					$[92] = t30;
					$[93] = t31;
					$[94] = t32;
				} else t32 = $[94];
				const t33 = failed === "execution";
				let t34;
				if ($[95] !== discard) {
					t34 = () => discard("execution");
					$[95] = discard;
					$[96] = t34;
				} else t34 = $[96];
				let t35;
				if ($[97] !== save) {
					t35 = (patch_2) => save(patch_2, "execution");
					$[97] = save;
					$[98] = t35;
				} else t35 = $[98];
				let t36;
				if ($[99] !== baseline || $[100] !== change || $[101] !== draft || $[102] !== saveSetting.isPending || $[103] !== t33 || $[104] !== t34 || $[105] !== t35) {
					t36 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Case, {
						cond: "execution",
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Runtime, {
							section: "execution",
							value: draft,
							baseline,
							pending: saveSetting.isPending,
							failed: t33,
							onChange: change,
							onDiscard: t34,
							onSave: t35
						}, "execution")
					});
					$[99] = baseline;
					$[100] = change;
					$[101] = draft;
					$[102] = saveSetting.isPending;
					$[103] = t33;
					$[104] = t34;
					$[105] = t35;
					$[106] = t36;
				} else t36 = $[106];
				const t37 = failed === "delivery";
				let t38;
				if ($[107] !== discard) {
					t38 = () => discard("delivery");
					$[107] = discard;
					$[108] = t38;
				} else t38 = $[108];
				let t39;
				if ($[109] !== save) {
					t39 = (patch_3) => save(patch_3, "delivery");
					$[109] = save;
					$[110] = t39;
				} else t39 = $[110];
				let t40;
				if ($[111] !== baseline || $[112] !== change || $[113] !== draft || $[114] !== saveSetting.isPending || $[115] !== t37 || $[116] !== t38 || $[117] !== t39) {
					t40 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Case, {
						cond: "delivery",
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Runtime, {
							section: "delivery",
							value: draft,
							baseline,
							pending: saveSetting.isPending,
							failed: t37,
							onChange: change,
							onDiscard: t38,
							onSave: t39
						}, "delivery")
					});
					$[111] = baseline;
					$[112] = change;
					$[113] = draft;
					$[114] = saveSetting.isPending;
					$[115] = t37;
					$[116] = t38;
					$[117] = t39;
					$[118] = t40;
				} else t40 = $[118];
				let t41;
				if ($[119] !== activeSection || $[120] !== t32 || $[121] !== t36 || $[122] !== t40) {
					t41 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Switch$3, {
						value: activeSection,
						children: [
							t32,
							t36,
							t40
						]
					});
					$[119] = activeSection;
					$[120] = t32;
					$[121] = t36;
					$[122] = t40;
					$[123] = t41;
				} else t41 = $[123];
				content = t41;
			}
			t22 = "@container flex min-w-0 flex-col gap-5 pb-10";
			if ($[124] !== t) {
				t23 = t("tabSettings");
				$[124] = t;
				$[125] = t23;
			} else t23 = $[125];
			let t29;
			if ($[126] !== t) {
				t29 = t("tabSettings");
				$[126] = t;
				$[127] = t29;
			} else t29 = $[127];
			let t30;
			if ($[128] !== t29) {
				t30 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
					className: "m-0 text-base font-medium text-(--dsw-alias-label-primary)",
					children: t29
				});
				$[128] = t29;
				$[129] = t30;
			} else t30 = $[129];
			let t31;
			if ($[130] !== t) {
				t31 = t("settingDescription");
				$[130] = t;
				$[131] = t31;
			} else t31 = $[131];
			let t32;
			if ($[132] !== t31) {
				t32 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: "m-0 mt-1 text-[13px] leading-5 text-(--dsw-alias-label-secondary)",
					children: t31
				});
				$[132] = t31;
				$[133] = t32;
			} else t32 = $[133];
			if ($[134] !== t30 || $[135] !== t32) {
				t24 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("header", {
					className: "flex flex-wrap items-start justify-between gap-3",
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [t30, t32] })
				});
				$[134] = t30;
				$[135] = t32;
				$[136] = t24;
			} else t24 = $[136];
			t20 = "grid min-w-0 gap-5 @min-[740px]:grid-cols-[172px_minmax(0,1fr)] @min-[940px]:gap-6";
			t28 = "self-start @min-[740px]:sticky @min-[740px]:top-4";
			if ($[137] !== t) {
				t25 = t("settingNavigation");
				$[137] = t;
				$[138] = t25;
			} else t25 = $[138];
			t26 = "flex flex-wrap gap-1 rounded-xl bg-(--dsw-alias-card-fill) p-1 @min-[740px]:flex-col @min-[740px]:bg-transparent @min-[740px]:p-0";
			t27 = sections.map((section_1) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
				id: `${id}-${section_1.value}`,
				type: "button",
				"aria-current": activeSection === section_1.value ? "page" : void 0,
				"aria-controls": `${id}-content`,
				onClick: () => setSettingSection(section_1.value),
				className: `flex cursor-pointer items-center gap-2.5 rounded-lg border-0 px-3 py-2 text-left font-[inherit] text-[13px] leading-5 outline-none transition-colors focus-visible:outline-2 focus-visible:outline-(--dsw-alias-state-business-primary) ${activeSection === section_1.value ? "bg-(--dsw-alias-card-fill) font-medium text-(--dsw-alias-label-primary)" : "bg-transparent text-(--dsw-alias-label-secondary) hover:bg-(--dsw-alias-card-fill)"}`,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(section_1.icon, { size: 16 }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "truncate",
						children: t(section_1.label)
					}),
					dirty[section_1.value] && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "ml-auto size-1.5 rounded-full bg-(--dsw-alias-state-business-primary)",
						"aria-label": t("settingUnsaved")
					})
				]
			}, section_1.value));
			$[54] = activeSection;
			$[55] = baseline;
			$[56] = change;
			$[57] = deliveryDirty;
			$[58] = discard;
			$[59] = draft;
			$[60] = executionDirty;
			$[61] = failed;
			$[62] = generalDirty;
			$[63] = id;
			$[64] = save;
			$[65] = saveSetting;
			$[66] = setSettingSection;
			$[67] = setting.error;
			$[68] = t;
			$[69] = content;
			$[70] = t20;
			$[71] = t22;
			$[72] = t23;
			$[73] = t24;
			$[74] = t25;
			$[75] = t26;
			$[76] = t27;
			$[77] = t28;
		} else {
			content = $[69];
			t20 = $[70];
			t22 = $[71];
			t23 = $[72];
			t24 = $[73];
			t25 = $[74];
			t26 = $[75];
			t27 = $[76];
			t28 = $[77];
		}
		let t29;
		if ($[139] !== t25 || $[140] !== t26 || $[141] !== t27) {
			t29 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("nav", {
				"aria-label": t25,
				className: t26,
				children: t27
			});
			$[139] = t25;
			$[140] = t26;
			$[141] = t27;
			$[142] = t29;
		} else t29 = $[142];
		if ($[143] !== t28 || $[144] !== t29) {
			t21 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("aside", {
				className: t28,
				children: t29
			});
			$[143] = t28;
			$[144] = t29;
			$[145] = t21;
		} else t21 = $[145];
		t14 = `${id}-content`;
		t15 = "region";
		t16 = `${id}-${activeSection}`;
		t17 = "flex min-w-0 flex-col gap-3";
		t18 = content;
		t19 = notice && !failed && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "status",
			className: "m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)",
			children: t(notices[notice])
		});
		$[27] = activeSection;
		$[28] = baseline;
		$[29] = change;
		$[30] = deliveryDirty;
		$[31] = discard;
		$[32] = draft;
		$[33] = executionDirty;
		$[34] = failed;
		$[35] = generalDirty;
		$[36] = id;
		$[37] = notice;
		$[38] = save;
		$[39] = saveSetting;
		$[40] = setSettingSection;
		$[41] = setting.error;
		$[42] = t;
		$[43] = t14;
		$[44] = t15;
		$[45] = t16;
		$[46] = t17;
		$[47] = t18;
		$[48] = t19;
		$[49] = t20;
		$[50] = t21;
		$[51] = t22;
		$[52] = t23;
		$[53] = t24;
	} else {
		t14 = $[43];
		t15 = $[44];
		t16 = $[45];
		t17 = $[46];
		t18 = $[47];
		t19 = $[48];
		t20 = $[49];
		t21 = $[50];
		t22 = $[51];
		t23 = $[52];
		t24 = $[53];
	}
	let t25;
	if ($[146] !== t14 || $[147] !== t15 || $[148] !== t16 || $[149] !== t17 || $[150] !== t18 || $[151] !== t19) {
		t25 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			id: t14,
			role: t15,
			"aria-labelledby": t16,
			className: t17,
			children: [t18, t19]
		});
		$[146] = t14;
		$[147] = t15;
		$[148] = t16;
		$[149] = t17;
		$[150] = t18;
		$[151] = t19;
		$[152] = t25;
	} else t25 = $[152];
	let t26;
	if ($[153] !== t20 || $[154] !== t21 || $[155] !== t25) {
		t26 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: t20,
			children: [t21, t25]
		});
		$[153] = t20;
		$[154] = t21;
		$[155] = t25;
		$[156] = t26;
	} else t26 = $[156];
	let t27;
	if ($[157] !== t22 || $[158] !== t23 || $[159] !== t24 || $[160] !== t26) {
		t27 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
			className: t22,
			"aria-label": t23,
			children: [t24, t26]
		});
		$[157] = t22;
		$[158] = t23;
		$[159] = t24;
		$[160] = t26;
		$[161] = t27;
	} else t27 = $[161];
	return t27;
}
function _temp3$6(input) {
	return patchApiSupermeshSetting(input);
}
function _temp2$11() {
	return getApiSupermeshSetting();
}
function _temp$16(state) {
	return state.setting.section;
}
// src/client/pages/ticket/detail/components/arrivals.tsx
function Arrivals(t0) {
	const $ = (0, react_compiler_runtime.c)(13);
	const { triggers, inbox } = t0;
	const { t } = useTranslation();
	let t1;
	let t2;
	if ($[0] !== inbox || $[1] !== t || $[2] !== triggers) {
		t2 = Symbol.for("react.early_return_sentinel");
		bb0: {
			let t3;
			if ($[5] !== triggers) {
				t3 = (message) => !message.triggerId || !triggers.some((trigger_0) => trigger_0.id === message.triggerId);
				$[5] = triggers;
				$[6] = t3;
			} else t3 = $[6];
			const arrivals = [...triggers.map(_temp$15), ...inbox.filter(t3).map(_temp2$10)].sort(_temp3$5);
			let t4;
			if ($[7] !== t) {
				t4 = (arrival) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
					className: "flex min-w-0 items-start gap-2 text-[13px] leading-5",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.StateDot, {
							state: "idle",
							size: 6,
							className: "mt-[7px] shrink-0"
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
							className: "min-w-0 flex-1 whitespace-pre-wrap text-(--dsw-alias-label-secondary) [overflow-wrap:anywhere]",
							children: [arrival.message, arrival.answer && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "block",
								children: arrival.answer
							})]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("time", {
							dateTime: arrival.at,
							className: "shrink-0 whitespace-nowrap text-xs text-(--dsw-alias-label-tertiary) tabular-nums",
							children: t("ticketArrivedAgo", { count: Math.max(0, Math.floor((Date.now() - new Date(arrival.at).getTime()) / 36e5)) })
						})
					]
				}, arrival.id);
				$[7] = t;
				$[8] = t4;
			} else t4 = $[8];
			const row = t4;
			if (!arrivals.length) {
				let t5;
				if ($[9] !== t) {
					t5 = t("ticketArrivalsEmpty");
					$[9] = t;
					$[10] = t5;
				} else t5 = $[10];
				let t6;
				if ($[11] !== t5) {
					t6 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Empty, {
						inline: true,
						title: t5
					});
					$[11] = t5;
					$[12] = t6;
				} else t6 = $[12];
				t2 = t6;
				break bb0;
			}
			t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "flex min-w-0 flex-col gap-3",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
					className: "m-0 flex list-none flex-col gap-2 p-0",
					children: arrivals.slice(0, 2).map(row)
				}), arrivals.length > 2 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("details", {
					className: "group",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("summary", {
						className: "flex cursor-pointer list-none items-center gap-3 rounded-md py-1 text-xs text-(--dsw-alias-label-secondary) hover:text-(--dsw-alias-label-primary) focus-visible:outline-2 focus-visible:outline-(--dsw-alias-state-business-primary) [&::-webkit-details-marker]:hidden",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								"aria-hidden": "true",
								className: "h-px flex-1 bg-(--dsw-alias-border-l3)"
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "group-open:hidden",
								children: t("ticketExpandArrivals")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "hidden group-open:inline",
								children: t("ticketCollapseArrivals")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								"aria-hidden": "true",
								className: "h-px flex-1 bg-(--dsw-alias-border-l3)"
							})
						]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
						className: "m-0 mt-3 flex list-none flex-col gap-2 p-0",
						children: arrivals.slice(2).map(row)
					})]
				})]
			});
		}
		$[0] = inbox;
		$[1] = t;
		$[2] = triggers;
		$[3] = t1;
		$[4] = t2;
	} else {
		t1 = $[3];
		t2 = $[4];
	}
	if (t2 !== Symbol.for("react.early_return_sentinel")) return t2;
	return t1;
}
function _temp3$5(a, b) {
	return b.at.localeCompare(a.at);
}
function _temp2$10(message_0) {
	return {
		id: `inbox-${message_0.id}`,
		message: message_0.message,
		at: message_0.createdAt,
		answer: message_0.answer
	};
}
function _temp$15(trigger) {
	return {
		id: `trigger-${trigger.id}`,
		message: trigger.text,
		at: trigger.at,
		answer: null
	};
}
// src/client/pages/ticket/detail/components/section.tsx
function Section(t0) {
	const $ = (0, react_compiler_runtime.c)(7);
	const { title, meta, children } = t0;
	let t1;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "h-3 w-0.5 shrink-0 rounded-full bg-(--dsw-alias-state-business-primary) mt-px",
			"aria-hidden": "true"
		});
		$[0] = t1;
	} else t1 = $[0];
	let t2;
	if ($[1] !== meta || $[2] !== title) {
		t2 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("h3", {
			className: "m-0 flex flex-wrap items-center gap-2 text-sm leading-5 font-medium",
			children: [
				t1,
				title,
				meta
			]
		});
		$[1] = meta;
		$[2] = title;
		$[3] = t2;
	} else t2 = $[3];
	let t3;
	if ($[4] !== children || $[5] !== t2) {
		t3 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
			className: "flex min-w-0 flex-col gap-3 rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-4 py-4",
			children: [t2, children]
		});
		$[4] = children;
		$[5] = t2;
		$[6] = t3;
	} else t3 = $[6];
	return t3;
}
// src/client/pages/ticket/detail/components/issues.tsx
function Issues(t0) {
	const $ = (0, react_compiler_runtime.c)(12);
	const { issues } = t0;
	const { t } = useTranslation();
	const { openThread } = useActions();
	let t1;
	if ($[0] !== t) {
		t1 = t("ticketIssues");
		$[0] = t;
		$[1] = t1;
	} else t1 = $[1];
	let t2;
	if ($[2] !== issues.length) {
		t2 = issues.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "text-xs font-normal text-(--dsw-alias-label-tertiary)",
			children: issues.length
		});
		$[2] = issues.length;
		$[3] = t2;
	} else t2 = $[3];
	let t3;
	if ($[4] !== issues || $[5] !== openThread || $[6] !== t) {
		t3 = issues.length ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
			className: "m-0 flex list-none flex-col gap-2.5 p-0",
			children: issues.map((issue) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("li", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
				type: "button",
				className: "group/issue flex w-full cursor-pointer items-start gap-2 rounded-md border-0 bg-transparent p-0 text-left text-[13px] leading-5 font-[inherit] outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--dsw-alias-state-business-primary)",
				onClick: () => openThread(issue.id),
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					"aria-hidden": "true",
					title: "Issue 状态未提供",
					className: "mt-0.5 shrink-0 text-(--dsw-alias-label-tertiary)",
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(IssueOpenIcon, {
						width: 14,
						height: 14
					})
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "min-w-0 text-(--dsw-alias-label-secondary) [overflow-wrap:anywhere]",
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "underline-offset-4 group-hover/issue:underline group-focus-visible/issue:underline",
						children: issue.title
					})
				})]
			}) }, issue.id))
		}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Empty, {
			inline: true,
			title: t("ticketIssuesEmpty")
		});
		$[4] = issues;
		$[5] = openThread;
		$[6] = t;
		$[7] = t3;
	} else t3 = $[7];
	let t4;
	if ($[8] !== t1 || $[9] !== t2 || $[10] !== t3) {
		t4 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Section, {
			title: t1,
			meta: t2,
			children: t3
		});
		$[8] = t1;
		$[9] = t2;
		$[10] = t3;
		$[11] = t4;
	} else t4 = $[11];
	return t4;
}
// src/client/pages/ticket/detail/components/metric.tsx
function Metric(t0) {
	const $ = (0, react_compiler_runtime.c)(10);
	const { label, icon, children } = t0;
	let t1;
	if ($[0] !== icon) {
		t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "absolute top-1/2 left-3 flex size-8 -translate-y-1/2 items-center justify-center rounded-lg bg-(--dsw-alias-card-fill) text-(--dsw-alias-label-secondary)",
			"aria-hidden": "true",
			children: icon
		});
		$[0] = icon;
		$[1] = t1;
	} else t1 = $[1];
	let t2;
	if ($[2] !== label || $[3] !== t1) {
		t2 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("dt", {
			className: "text-xs leading-4 text-(--dsw-alias-label-secondary)",
			children: [t1, label]
		});
		$[2] = label;
		$[3] = t1;
		$[4] = t2;
	} else t2 = $[4];
	let t3;
	if ($[5] !== children) {
		t3 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("dd", {
			className: "m-0 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[13px] leading-5 font-medium",
			children
		});
		$[5] = children;
		$[6] = t3;
	} else t3 = $[6];
	let t4;
	if ($[7] !== t2 || $[8] !== t3) {
		t4 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "relative flex min-h-15 min-w-0 flex-col justify-center gap-1.5 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) py-3 pr-3 pl-14",
			children: [t2, t3]
		});
		$[7] = t2;
		$[8] = t3;
		$[9] = t4;
	} else t4 = $[9];
	return t4;
}
// src/client/pages/ticket/detail/components/pr-status.tsx
function PrStatus(t0) {
	const $ = (0, react_compiler_runtime.c)(11);
	const { ticket } = t0;
	const { t } = useTranslation();
	if (!ticket.prUrl || !/^https?:\/\//i.test(ticket.prUrl)) return null;
	const blocked = ticket.prState === "open" && ticket.ciState === "failing";
	let t1;
	if ($[0] !== blocked || $[1] !== t || $[2] !== ticket.prState || $[3] !== ticket.prUrl) {
		const { Icon, color, label } = {
			open: {
				Icon: PullRequestIcon,
				color: "var(--dsw-alias-state-success-primary)",
				label: "ticketPrOpen"
			},
			blocked: {
				Icon: PullRequestIcon,
				color: "var(--dsw-alias-state-warn-primary)",
				label: "ticketPrBlocked"
			},
			merged: {
				Icon: PullRequestMergedIcon,
				color: "var(--dsw-alias-state-done-primary)",
				label: "ticketPrMerged"
			},
			closed: {
				Icon: PullRequestClosedIcon,
				color: "var(--dsw-alias-state-error-primary)",
				label: "ticketPrClosed"
			},
			unknown: {
				Icon: PullRequestIcon,
				color: "var(--dsw-alias-label-tertiary)",
				label: null
			}
		}[blocked ? "blocked" : ticket.prState ?? "unknown"];
		let t2;
		if ($[5] !== ticket.prUrl) {
			t2 = ticket.prUrl.match(/\/pull\/(\d+)/)?.[1];
			$[5] = ticket.prUrl;
			$[6] = t2;
		} else t2 = $[6];
		const number = t2;
		const description = [number ? `PR #${number}` : "PR", label ? t(label) : ""].filter(Boolean).join(" · ");
		const t3 = ticket.prUrl;
		let t4;
		if ($[7] !== t) {
			t4 = t("overviewOpenPr");
			$[7] = t;
			$[8] = t4;
		} else t4 = $[8];
		const t5 = number ? `PR #${number}` : "PR";
		let t6;
		if ($[9] !== t5) {
			t6 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "tabular-nums",
				children: t5
			});
			$[9] = t5;
			$[10] = t6;
		} else t6 = $[10];
		t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("a", {
			href: t3,
			target: "_blank",
			rel: "noreferrer",
			"aria-label": t4,
			title: description,
			className: "inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-2.5 text-xs leading-4 font-medium text-(--dsw-alias-label-primary) no-underline outline-none transition-colors hover:bg-(--dsw-alias-interactive-bg-hover) active:bg-(--dsw-alias-interactive-bg-hover) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--dsw-alias-state-business-primary)",
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Icon, {
					width: 12,
					height: 12,
					style: { color }
				}),
				t6,
				label && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "text-[11px] font-normal text-(--dsw-alias-label-secondary)",
					children: t(label)
				})
			]
		});
		$[0] = blocked;
		$[1] = t;
		$[2] = ticket.prState;
		$[3] = ticket.prUrl;
		$[4] = t1;
	} else t1 = $[4];
	return t1;
}
// src/client/pages/ticket/detail/components/relations.tsx
function Relations(t0) {
	const $ = (0, react_compiler_runtime.c)(13);
	const { links, ticketId, empty, clear } = t0;
	const { openTicket } = useActions();
	const { t } = useTranslation();
	let t1;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t1 = {
			queryKey: keys.ticketPage(1, 100),
			queryFn: _temp$14
		};
		$[0] = t1;
	} else t1 = $[0];
	const { data: tickets, error } = (0, _tanstack_react_query.useQuery)(t1);
	let t2;
	let t3;
	if ($[1] !== clear || $[2] !== empty || $[3] !== error || $[4] !== links || $[5] !== openTicket || $[6] !== t || $[7] !== ticketId || $[8] !== tickets?.data) {
		t3 = Symbol.for("react.early_return_sentinel");
		bb0: {
			const statusLabels = {
				queued: "ticketStatusQueued",
				running: "overviewStatusRunning",
				idle: "ticketStatusIdle",
				review: "overviewStatusReview",
				done: "overviewCompleted",
				completed: "overviewCompleted",
				cancelled: "ticketStatusCancelled"
			};
			if (error) {
				const t4 = error instanceof Error ? error.message : "任务列表加载失败";
				let t5;
				if ($[11] !== t4) {
					t5 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						role: "alert",
						className: "m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)",
						children: t4
					});
					$[11] = t4;
					$[12] = t5;
				} else t5 = $[12];
				t3 = t5;
				break bb0;
			}
			t2 = links.length ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
				className: "m-0 flex list-none flex-col gap-2 p-0",
				children: links.map((link) => {
					const id = link.ticketId === ticketId ? link.relatedId : link.ticketId;
					const task_0 = tickets?.data.find((task) => task.id === id);
					return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
						className: "flex flex-wrap items-center gap-x-2 gap-y-1",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)(_deepseek_ai_dsh_client_ui_primitives.Button, {
							variant: "ghost",
							size: "sm",
							className: "max-w-full !h-auto !justify-start !whitespace-normal text-left",
							onClick: () => openTicket(id),
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "text-xs text-(--dsw-alias-label-secondary)",
								children: id
							}), task_0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "[overflow-wrap:anywhere]",
								children: task_0.title
							})]
						}), task_0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
							tone: task_0.prepareError ? "danger" : ["done", "completed"].includes(task_0.status) ? "success" : task_0.status === "review" ? "warning" : task_0.status === "running" ? "info" : "quiet",
							children: task_0.paused && ![
								"done",
								"completed",
								"cancelled"
							].includes(task_0.status) ? t("ticketStatusPaused") : t(statusLabels[task_0.status])
						})]
					}, link.ticketId + link.relatedId + link.kind);
				})
			}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Empty, {
				inline: true,
				title: empty,
				icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.StateDot, {
					state: clear ? "done" : "idle",
					size: 7
				})
			});
		}
		$[1] = clear;
		$[2] = empty;
		$[3] = error;
		$[4] = links;
		$[5] = openTicket;
		$[6] = t;
		$[7] = ticketId;
		$[8] = tickets?.data;
		$[9] = t2;
		$[10] = t3;
	} else {
		t2 = $[9];
		t3 = $[10];
	}
	if (t3 !== Symbol.for("react.early_return_sentinel")) return t3;
	return t2;
}
function _temp$14() {
	return getApiSupermeshTicket({
		page: "1",
		pageSize: "100"
	});
}
// src/client/pages/ticket/detail/page.tsx
function TicketDetail() {
	const $ = (0, react_compiler_runtime.c)(122);
	const { t } = useTranslation();
	const ctx = useDshContext();
	const { go } = useActions();
	const { ticketId, returnTo } = useStore(_temp$13);
	let t0;
	if ($[0] !== ticketId) {
		t0 = keys.ticketDetail(ticketId ?? "");
		$[0] = ticketId;
		$[1] = t0;
	} else t0 = $[1];
	let t1;
	if ($[2] !== ticketId) {
		t1 = () => getApiSupermeshTicketId({ id: ticketId ?? "" });
		$[2] = ticketId;
		$[3] = t1;
	} else t1 = $[3];
	const t2 = Boolean(ticketId);
	let t3;
	if ($[4] !== t0 || $[5] !== t1 || $[6] !== t2) {
		t3 = {
			queryKey: t0,
			queryFn: t1,
			enabled: t2,
			staleTime: 0,
			gcTime: 0,
			refetchOnMount: "always"
		};
		$[4] = t0;
		$[5] = t1;
		$[6] = t2;
		$[7] = t3;
	} else t3 = $[7];
	const { data: stored, isLoading, error } = (0, _tanstack_react_query.useQuery)(t3);
	let t4;
	if ($[8] === Symbol.for("react.memo_cache_sentinel")) {
		t4 = {
			queryKey: keys.channel,
			queryFn: getApiSupermeshChannel
		};
		$[8] = t4;
	} else t4 = $[8];
	const { data: channelList } = (0, _tanstack_react_query.useQuery)(t4);
	let t5;
	if ($[9] === Symbol.for("react.memo_cache_sentinel")) {
		t5 = {
			queryKey: keys.group,
			queryFn: getApiSupermeshGroup,
			refetchInterval: 15e3
		};
		$[9] = t5;
	} else t5 = $[9];
	const { data: groupList } = (0, _tanstack_react_query.useQuery)(t5);
	const client = (0, _tanstack_react_query.useQueryClient)();
	let t6;
	if ($[10] !== ticketId) {
		t6 = (paused) => patchApiSupermeshTicketId({ id: ticketId ?? "" }, {
			paused,
			reason: paused ? "paused_by_user" : "resumed_by_user"
		});
		$[10] = ticketId;
		$[11] = t6;
	} else t6 = $[11];
	let t7;
	if ($[12] !== client) {
		t7 = () => client.invalidateQueries();
		$[12] = client;
		$[13] = t7;
	} else t7 = $[13];
	let t8;
	if ($[14] !== t6 || $[15] !== t7) {
		t8 = {
			mutationFn: t6,
			onSettled: t7
		};
		$[14] = t6;
		$[15] = t7;
		$[16] = t8;
	} else t8 = $[16];
	const pause = (0, _tanstack_react_query.useMutation)(t8);
	let t9;
	if ($[17] !== ticketId) {
		t9 = () => patchApiSupermeshTicketId({ id: ticketId ?? "" }, {
			status: "cancelled",
			reason: "cancelled_by_user"
		});
		$[17] = ticketId;
		$[18] = t9;
	} else t9 = $[18];
	let t10;
	if ($[19] !== client) {
		t10 = () => client.invalidateQueries();
		$[19] = client;
		$[20] = t10;
	} else t10 = $[20];
	let t11;
	if ($[21] !== t10 || $[22] !== t9) {
		t11 = {
			mutationFn: t9,
			onSettled: t10
		};
		$[21] = t10;
		$[22] = t9;
		$[23] = t11;
	} else t11 = $[23];
	const cancel = (0, _tanstack_react_query.useMutation)(t11);
	const [confirming, setConfirming] = (0, react.useState)(false);
	const detail = stored?.ticket?.id === ticketId ? stored : null;
	const task = detail?.ticket;
	const unavailable = stored !== void 0 && !detail;
	let t12;
	if ($[24] !== detail?.executions) {
		t12 = detail?.executions.toSorted(_temp2$9).at(-1);
		$[24] = detail?.executions;
		$[25] = t12;
	} else t12 = $[25];
	const latest = t12;
	let t13;
	if ($[26] !== channelList || $[27] !== task?.channelId) {
		t13 = channelList?.find((channel) => channel.id === task?.channelId);
		$[26] = channelList;
		$[27] = task?.channelId;
		$[28] = t13;
	} else t13 = $[28];
	const channel_0 = t13;
	let t14;
	if ($[29] !== task) {
		t14 = task?.status !== "queued" && task?.startedAt ? Math.max(0, Math.floor((new Date(task.endedAt ?? /* @__PURE__ */ new Date()).getTime() - new Date(task.startedAt).getTime()) / 1e3)) : null;
		$[29] = task;
		$[30] = t14;
	} else t14 = $[30];
	const seconds = t14;
	let t15;
	if ($[31] !== detail?.inbox) {
		t15 = new Set(detail?.inbox.map(_temp3$4).filter(_temp4$3));
		$[31] = detail?.inbox;
		$[32] = t15;
	} else t15 = $[32];
	let t16;
	if ($[33] !== t15) {
		t16 = [...t15];
		$[33] = t15;
		$[34] = t16;
	} else t16 = $[34];
	let t17;
	if ($[35] !== groupList || $[36] !== t16) {
		t17 = t16.map((id_0) => ({
			id: id_0,
			group: groupList?.find((group) => group.id === `supervisor:${id_0}`)
		}));
		$[35] = groupList;
		$[36] = t16;
		$[37] = t17;
	} else t17 = $[37];
	const supervisors = t17;
	let t18;
	let t19;
	let t20;
	let t21;
	let t22;
	let t23;
	let t24;
	if ($[38] !== cancel.isPending || $[39] !== channel_0 || $[40] !== ctx || $[41] !== detail || $[42] !== error || $[43] !== go || $[44] !== isLoading || $[45] !== latest || $[46] !== pause || $[47] !== returnTo || $[48] !== seconds || $[49] !== supervisors || $[50] !== t || $[51] !== task || $[52] !== unavailable) {
		const statusLabels = {
			queued: "ticketStatusQueued",
			running: "overviewStatusRunning",
			idle: "ticketStatusIdle",
			review: "overviewStatusReview",
			done: "overviewCompleted",
			completed: "overviewCompleted",
			cancelled: "ticketStatusCancelled"
		};
		const attention = Boolean(task && (task.prepareError || task.paused) && ![
			"done",
			"completed",
			"cancelled"
		].includes(task.status));
		t18 = "@container flex min-w-0 flex-col gap-5 pb-10";
		if ($[60] !== t) {
			t19 = t("ticketDetail");
			$[60] = t;
			$[61] = t19;
		} else t19 = $[61];
		let t25;
		if ($[62] === Symbol.for("react.memo_cache_sentinel")) {
			t25 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ArrowLeftIcon, {
				width: 16,
				height: 16
			});
			$[62] = t25;
		} else t25 = $[62];
		let t26;
		if ($[63] !== go || $[64] !== returnTo) {
			t26 = () => go(returnTo);
			$[63] = go;
			$[64] = returnTo;
			$[65] = t26;
		} else t26 = $[65];
		let t27;
		if ($[66] !== t) {
			t27 = t("ticketBack");
			$[66] = t;
			$[67] = t27;
		} else t27 = $[67];
		if ($[68] !== t26 || $[69] !== t27) {
			t20 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
				variant: "ghost",
				size: "sm",
				icon: t25,
				onClick: t26,
				children: t27
			}) });
			$[68] = t26;
			$[69] = t27;
			$[70] = t20;
		} else t20 = $[70];
		if ($[71] !== isLoading) {
			t21 = isLoading && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				role: "status",
				children: "加载中…"
			});
			$[71] = isLoading;
			$[72] = t21;
		} else t21 = $[72];
		if ($[73] !== error || $[74] !== unavailable) {
			t22 = (error || unavailable) && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				role: "alert",
				children: error instanceof Error ? error.message : "任务不存在或无法读取"
			});
			$[73] = error;
			$[74] = unavailable;
			$[75] = t22;
		} else t22 = $[75];
		if ($[76] !== error || $[77] !== isLoading || $[78] !== t || $[79] !== task || $[80] !== unavailable) {
			t23 = !task && !isLoading && !error && !unavailable && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Empty, {
				title: t("ticketNotFound"),
				description: t("ticketNotFoundDescription"),
				icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SupermeshIcon, {
					width: 28,
					height: 28
				})
			});
			$[76] = error;
			$[77] = isLoading;
			$[78] = t;
			$[79] = task;
			$[80] = unavailable;
			$[81] = t23;
		} else t23 = $[81];
		t24 = task && detail && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
				className: "flex flex-wrap items-start justify-between gap-x-5 gap-y-3",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "min-w-0",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "mb-2 flex flex-wrap items-center gap-3",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "text-xs text-(--dsw-alias-label-tertiary)",
							children: task.id
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
							tone: attention ? "danger" : ["done", "completed"].includes(task.status) ? "success" : task.status === "running" ? "info" : task.status === "review" ? "warning" : "quiet",
							children: attention ? t(task.paused ? "ticketStatusPaused" : "overviewStatusIntervention") : t(statusLabels[task.status])
						})]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
						className: "m-0 text-lg leading-7 font-medium [overflow-wrap:anywhere]",
						children: task.title
					})]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "flex min-w-0 flex-col items-end gap-1.5",
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center justify-end gap-2",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(PrStatus, { ticket: task }),
							![
								"done",
								"completed",
								"cancelled"
							].includes(task.status) && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
								variant: "outline",
								size: "sm",
								disabled: pause.isPending,
								onClick: () => pause.mutate(!task.paused),
								children: task.paused ? t("ticketResume") : t("ticketPause")
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
								variant: "outline",
								size: "sm",
								disabled: cancel.isPending,
								className: "border-(--dsw-alias-state-error-primary) text-(--dsw-alias-state-error-primary)",
								onClick: () => setConfirming(true),
								children: t("ticketCancel")
							})] }),
							latest?.id && (latest.status === "running" || latest.startedAt) && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
								variant: "outline",
								size: "sm",
								onClick: () => ctx.uiWorkspace.openSession(latest.id),
								children: t("overviewOpenSession")
							})
						]
					})
				})]
			}),
			task.prepareError && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				role: "alert",
				children: task.prepareError
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("dl", {
				className: "m-0 grid min-w-0 gap-3 @min-[460px]:grid-cols-2 @min-[820px]:grid-cols-4",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Metric, {
						label: t("ticketProject"),
						icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SupermeshIcon, {
							width: 17,
							height: 17
						}),
						children: detail.project ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
							className: "inline-flex min-w-0 items-center gap-1.5",
							title: detail.project.directory,
							children: [task.channelId === "github" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(GitHubIcon, {
								width: 14,
								height: 14,
								className: "shrink-0"
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "truncate",
								children: detail.project.name
							})]
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Empty, {
							inline: true,
							title: t("ticketProjectEmpty"),
							className: "font-normal"
						})
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Metric, {
						label: t("ticketChannel"),
						icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChannelsIcon, {
							width: 17,
							height: 17
						}),
						children: [channel_0?.name ?? task.channelId, channel_0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
							className: "inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-normal text-(--dsw-alias-label-secondary)",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.StateDot, {
								state: channel_0.status === "online" ? "done" : "idle",
								size: 6
							}), t(channel_0.status === "online" ? "ticketChannelConnected" : "overviewDisconnected")]
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Metric, {
						label: t(task.status === "queued" ? "ticketWaitDuration" : "ticketExecutionDuration"),
						icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ActivityIcon, {
							width: 17,
							height: 17
						}),
						children: seconds !== null ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "tabular-nums",
							children: seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Empty, {
							inline: true,
							title: t("ticketDurationUnknown"),
							className: "font-normal"
						})
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Metric, {
						label: t("ticketExecutionBranch"),
						icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(GitBranchIcon, {
							width: 17,
							height: 17
						}),
						children: latest?.branch ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "min-w-0 truncate font-mono text-xs",
							title: latest.branch,
							children: latest.branch
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Empty, {
							inline: true,
							title: t("ticketBranchPending"),
							className: "font-normal"
						})
					})
				]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "grid min-w-0 gap-4 @min-[740px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "flex min-w-0 flex-col gap-4",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Issues, { issues: detail.topics.filter(_temp5$1) }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Section, {
							title: t("ticketDependencies"),
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Relations, {
								links: detail.dependencies.filter(_temp6$1),
								ticketId: task.id,
								empty: t("ticketDependenciesEmpty"),
								clear: true
							})
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Section, {
							title: t("ticketRelatedTasks"),
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Relations, {
								links: detail.dependencies.filter(_temp7$1),
								ticketId: task.id,
								empty: t("ticketRelatedTasksEmpty")
							})
						})
					]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "grid min-w-0 grid-rows-[auto_1fr] gap-4",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Section, {
						title: t("graphSupervisor"),
						children: supervisors.length ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
							className: "m-0 flex list-none flex-col gap-2 p-0",
							children: supervisors.map((t28) => {
								const { id: id_1, group: group_0 } = t28;
								return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
									className: "flex flex-wrap items-center justify-between gap-2",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "min-w-0 text-[13px] [overflow-wrap:anywhere]",
										children: group_0?.label ?? id_1
									}), group_0?.sessionId && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
										size: "sm",
										variant: "outline",
										onClick: () => ctx.uiWorkspace.openSession(group_0.sessionId),
										children: t("overviewOpenSession")
									})]
								}, id_1);
							})
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Empty, {
							inline: true,
							title: t("ticketSupervisorEmpty")
						})
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Section, {
						title: t("ticketArrivals"),
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Arrivals, {
							triggers: detail.triggers,
							inbox: detail.inbox
						}, task.id)
					})]
				})]
			})
		] });
		$[38] = cancel.isPending;
		$[39] = channel_0;
		$[40] = ctx;
		$[41] = detail;
		$[42] = error;
		$[43] = go;
		$[44] = isLoading;
		$[45] = latest;
		$[46] = pause;
		$[47] = returnTo;
		$[48] = seconds;
		$[49] = supervisors;
		$[50] = t;
		$[51] = task;
		$[52] = unavailable;
		$[53] = t18;
		$[54] = t19;
		$[55] = t20;
		$[56] = t21;
		$[57] = t22;
		$[58] = t23;
		$[59] = t24;
	} else {
		t18 = $[53];
		t19 = $[54];
		t20 = $[55];
		t21 = $[56];
		t22 = $[57];
		t23 = $[58];
		t24 = $[59];
	}
	let t25;
	if ($[82] === Symbol.for("react.memo_cache_sentinel")) {
		t25 = () => setConfirming(false);
		$[82] = t25;
	} else t25 = $[82];
	let t26;
	if ($[83] !== t) {
		t26 = t("ticketCancelTitle");
		$[83] = t;
		$[84] = t26;
	} else t26 = $[84];
	let t27;
	if ($[85] !== t) {
		t27 = t("ticketCancelDismiss");
		$[85] = t;
		$[86] = t27;
	} else t27 = $[86];
	let t28;
	if ($[87] !== t) {
		t28 = t("ticketCancelDescription");
		$[87] = t;
		$[88] = t28;
	} else t28 = $[88];
	const t29 = cancel.isPending;
	let t30;
	if ($[89] === Symbol.for("react.memo_cache_sentinel")) {
		t30 = () => setConfirming(false);
		$[89] = t30;
	} else t30 = $[89];
	let t31;
	if ($[90] !== t) {
		t31 = t("ticketCancelDismiss");
		$[90] = t;
		$[91] = t31;
	} else t31 = $[91];
	let t32;
	if ($[92] !== cancel.isPending || $[93] !== t31) {
		t32 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
			variant: "outline",
			disabled: t29,
			onClick: t30,
			children: t31
		});
		$[92] = cancel.isPending;
		$[93] = t31;
		$[94] = t32;
	} else t32 = $[94];
	const t33 = cancel.isPending;
	let t34;
	if ($[95] !== cancel) {
		t34 = () => cancel.mutate(void 0, { onSuccess: () => setConfirming(false) });
		$[95] = cancel;
		$[96] = t34;
	} else t34 = $[96];
	const t35 = cancel.isPending ? "ticketCancelling" : "ticketCancelConfirm";
	let t36;
	if ($[97] !== t || $[98] !== t35) {
		t36 = t(t35);
		$[97] = t;
		$[98] = t35;
		$[99] = t36;
	} else t36 = $[99];
	let t37;
	if ($[100] !== cancel.isPending || $[101] !== t34 || $[102] !== t36) {
		t37 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
			variant: "primary",
			className: "border-(--dsw-alias-state-error-primary) text-(--dsw-alias-state-error-primary)",
			disabled: t33,
			onClick: t34,
			children: t36
		});
		$[100] = cancel.isPending;
		$[101] = t34;
		$[102] = t36;
		$[103] = t37;
	} else t37 = $[103];
	let t38;
	if ($[104] !== t32 || $[105] !== t37) {
		t38 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [t32, t37] });
		$[104] = t32;
		$[105] = t37;
		$[106] = t38;
	} else t38 = $[106];
	let t39;
	if ($[107] !== confirming || $[108] !== t26 || $[109] !== t27 || $[110] !== t28 || $[111] !== t38) {
		t39 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Modal, {
			open: confirming,
			onClose: t25,
			title: t26,
			closeLabel: t27,
			description: t28,
			footer: t38
		});
		$[107] = confirming;
		$[108] = t26;
		$[109] = t27;
		$[110] = t28;
		$[111] = t38;
		$[112] = t39;
	} else t39 = $[112];
	let t40;
	if ($[113] !== t18 || $[114] !== t19 || $[115] !== t20 || $[116] !== t21 || $[117] !== t22 || $[118] !== t23 || $[119] !== t24 || $[120] !== t39) {
		t40 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
			className: t18,
			"aria-label": t19,
			children: [
				t20,
				t21,
				t22,
				t23,
				t24,
				t39
			]
		});
		$[113] = t18;
		$[114] = t19;
		$[115] = t20;
		$[116] = t21;
		$[117] = t22;
		$[118] = t23;
		$[119] = t24;
		$[120] = t39;
		$[121] = t40;
	} else t40 = $[121];
	return t40;
}
function _temp7$1(link_0) {
	return link_0.kind === "relates";
}
function _temp6$1(link) {
	return link.kind === "depends";
}
function _temp5$1(topic) {
	return topic.kind === "issue";
}
function _temp4$3(id) {
	return Boolean(id);
}
function _temp3$4(message) {
	return message.supervisorId;
}
function _temp2$9(a, b) {
	return a.createdAt.localeCompare(b.createdAt);
}
function _temp$13(state) {
	return state.navigation;
}
// src/client/components/pagination.tsx
function range(start, end) {
	return Array.from({ length: Math.max(0, end - start + 1) }, (_, index) => start + index);
}
function pages(page, pageCount) {
	if (pageCount <= 7) return range(1, pageCount);
	if (page <= 4) return [
		...range(1, 5),
		"gap",
		pageCount
	];
	if (page >= pageCount - 3) return [
		1,
		"gap",
		...range(pageCount - 4, pageCount)
	];
	return [
		1,
		"gap",
		page - 1,
		page,
		page + 1,
		"gap",
		pageCount
	];
}
function Pagination(t0) {
	const $ = (0, react_compiler_runtime.c)(45);
	const { page, pageCount, onChange, className } = t0;
	const { t } = useTranslation();
	if (pageCount <= 1) return null;
	let t1;
	if ($[0] !== onChange || $[1] !== page || $[2] !== pageCount) {
		t1 = (next) => {
			if (next >= 1 && next <= pageCount && next !== page) onChange(next);
		};
		$[0] = onChange;
		$[1] = page;
		$[2] = pageCount;
		$[3] = t1;
	} else t1 = $[3];
	const go = t1;
	const t2 = `flex flex-wrap items-center justify-end gap-1 ${className ?? ""}`;
	let t3;
	if ($[4] !== t) {
		t3 = t("paginationLabel");
		$[4] = t;
		$[5] = t3;
	} else t3 = $[5];
	const t4 = page <= 1;
	let t5;
	if ($[6] !== go || $[7] !== page) {
		t5 = () => go(page - 1);
		$[6] = go;
		$[7] = page;
		$[8] = t5;
	} else t5 = $[8];
	let t6;
	if ($[9] !== t) {
		t6 = t("paginationPrevious");
		$[9] = t;
		$[10] = t6;
	} else t6 = $[10];
	let t7;
	if ($[11] !== t) {
		t7 = t("paginationPrevious");
		$[11] = t;
		$[12] = t7;
	} else t7 = $[12];
	let t8;
	if ($[13] !== t4 || $[14] !== t5 || $[15] !== t6 || $[16] !== t7) {
		t8 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
			size: "sm",
			variant: "ghost",
			disabled: t4,
			onClick: t5,
			"aria-label": t6,
			children: t7
		});
		$[13] = t4;
		$[14] = t5;
		$[15] = t6;
		$[16] = t7;
		$[17] = t8;
	} else t8 = $[17];
	let t9;
	if ($[18] !== go || $[19] !== page || $[20] !== pageCount || $[21] !== t) {
		let t10;
		if ($[23] !== go || $[24] !== page || $[25] !== t) {
			t10 = (item, index) => item === "gap" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				"aria-hidden": "true",
				className: "px-1 text-xs leading-7 text-(--dsw-alias-label-tertiary)",
				children: "…"
			}, `gap-${index}`) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
				size: "sm",
				variant: item === page ? "outline" : "ghost",
				"aria-current": item === page ? "page" : void 0,
				"aria-label": t("paginationPage", { page: item }),
				onClick: () => go(item),
				className: item === page ? "font-medium" : void 0,
				children: item
			}, item);
			$[23] = go;
			$[24] = page;
			$[25] = t;
			$[26] = t10;
		} else t10 = $[26];
		t9 = pages(page, pageCount).map(t10);
		$[18] = go;
		$[19] = page;
		$[20] = pageCount;
		$[21] = t;
		$[22] = t9;
	} else t9 = $[22];
	const t10 = page >= pageCount;
	let t11;
	if ($[27] !== go || $[28] !== page) {
		t11 = () => go(page + 1);
		$[27] = go;
		$[28] = page;
		$[29] = t11;
	} else t11 = $[29];
	let t12;
	if ($[30] !== t) {
		t12 = t("paginationNext");
		$[30] = t;
		$[31] = t12;
	} else t12 = $[31];
	let t13;
	if ($[32] !== t) {
		t13 = t("paginationNext");
		$[32] = t;
		$[33] = t13;
	} else t13 = $[33];
	let t14;
	if ($[34] !== t10 || $[35] !== t11 || $[36] !== t12 || $[37] !== t13) {
		t14 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
			size: "sm",
			variant: "ghost",
			disabled: t10,
			onClick: t11,
			"aria-label": t12,
			children: t13
		});
		$[34] = t10;
		$[35] = t11;
		$[36] = t12;
		$[37] = t13;
		$[38] = t14;
	} else t14 = $[38];
	let t15;
	if ($[39] !== t14 || $[40] !== t2 || $[41] !== t3 || $[42] !== t8 || $[43] !== t9) {
		t15 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("nav", {
			className: t2,
			"aria-label": t3,
			children: [
				t8,
				t9,
				t14
			]
		});
		$[39] = t14;
		$[40] = t2;
		$[41] = t3;
		$[42] = t8;
		$[43] = t9;
		$[44] = t15;
	} else t15 = $[44];
	return t15;
}
// src/client/hooks/use-debounced-value.ts
function useDebouncedValue(value, t0) {
	const $ = (0, react_compiler_runtime.c)(4);
	const delay = t0 === void 0 ? 200 : t0;
	const [debounced, setDebounced] = (0, react.useState)(value);
	let t1;
	let t2;
	if ($[0] !== delay || $[1] !== value) {
		t1 = () => {
			const timer = setTimeout(setDebounced, delay, value);
			return () => clearTimeout(timer);
		};
		t2 = [value, delay];
		$[0] = delay;
		$[1] = value;
		$[2] = t1;
		$[3] = t2;
	} else {
		t1 = $[2];
		t2 = $[3];
	}
	(0, react.useEffect)(t1, t2);
	return debounced;
}
// src/client/pages/ticket/model.ts
const TICKET_STATUS_OPTIONS = [
	{
		id: "all",
		label: "ticketAllStatuses"
	},
	{
		id: "in_progress",
		label: "overviewInProgress"
	},
	{
		id: "blocked",
		label: "overviewBlocked"
	},
	{
		id: "queued",
		label: "ticketStatusQueued"
	},
	{
		id: "running",
		label: "overviewStatusRunning"
	},
	{
		id: "idle",
		label: "ticketStatusIdle"
	},
	{
		id: "review",
		label: "overviewStatusReview"
	},
	{
		id: "completed",
		label: "overviewCompleted"
	},
	{
		id: "cancelled",
		label: "ticketStatusCancelled"
	}
];
// src/client/pages/ticket/components/filters.tsx
function Filters$1() {
	const $ = (0, react_compiler_runtime.c)(50);
	const { t } = useTranslation();
	const { filters, openFilter } = useStore(_temp$12);
	const { setTicketFilters, resetTicketFilters, setTicketFilterMenu } = useActions();
	let t0;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = {
			queryKey: keys.project,
			queryFn: _temp2$8
		};
		$[0] = t0;
	} else t0 = $[0];
	const projects = (0, _tanstack_react_query.useQuery)(t0);
	let t1;
	if ($[1] !== filters.channel || $[2] !== filters.hasPrOnly || $[3] !== filters.projectId || $[4] !== filters.query || $[5] !== filters.status) {
		t1 = filters.query.trim() || filters.channel !== "all" || filters.projectId !== "all" || filters.status !== "all" || filters.hasPrOnly;
		$[1] = filters.channel;
		$[2] = filters.hasPrOnly;
		$[3] = filters.projectId;
		$[4] = filters.query;
		$[5] = filters.status;
		$[6] = t1;
	} else t1 = $[6];
	const active = t1;
	let t2;
	let t3;
	let t4;
	let t5;
	if ($[7] !== active || $[8] !== filters || $[9] !== openFilter || $[10] !== projects.data || $[11] !== resetTicketFilters || $[12] !== setTicketFilterMenu || $[13] !== setTicketFilters || $[14] !== t) {
		const projectItems = [{
			id: "all",
			label: t("ticketAllProjects")
		}, ...(projects.data ?? []).filter(_temp3$3).map(_temp4$2)];
		const menus = [
			{
				key: "channel",
				label: t("triggerChannelFilter"),
				items: [
					{
						id: "all",
						label: t("triggerAllChannels")
					},
					{
						id: "github",
						label: "GitHub"
					},
					{
						id: "gitlab",
						label: "GitLab"
					},
					{
						id: "feishu",
						label: t("triggerFeishu")
					}
				]
			},
			{
				key: "projectId",
				label: t("ticketProjectFilter"),
				items: projectItems
			},
			{
				key: "status",
				label: t("ticketStatusFilter"),
				items: TICKET_STATUS_OPTIONS.map((option) => ({
					id: option.id,
					label: t(option.label)
				}))
			}
		];
		t2 = "flex flex-wrap items-center gap-2";
		const t6 = filters.query;
		let t7;
		if ($[19] !== setTicketFilters) {
			t7 = (event) => setTicketFilters({ query: event.currentTarget.value });
			$[19] = setTicketFilters;
			$[20] = t7;
		} else t7 = $[20];
		let t8;
		if ($[21] !== t) {
			t8 = t("ticketSearch");
			$[21] = t;
			$[22] = t8;
		} else t8 = $[22];
		let t9;
		if ($[23] !== t) {
			t9 = t("ticketSearch");
			$[23] = t;
			$[24] = t9;
		} else t9 = $[24];
		if ($[25] !== filters.query || $[26] !== t7 || $[27] !== t8 || $[28] !== t9) {
			t3 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
				type: "search",
				value: t6,
				onChange: t7,
				placeholder: t8,
				"aria-label": t9,
				className: "min-w-48 flex-1 !text-xs"
			});
			$[25] = filters.query;
			$[26] = t7;
			$[27] = t8;
			$[28] = t9;
			$[29] = t3;
		} else t3 = $[29];
		if ($[30] !== active || $[31] !== resetTicketFilters || $[32] !== t) {
			t4 = active && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
				size: "sm",
				variant: "ghost",
				onClick: resetTicketFilters,
				children: t("triggerReset")
			});
			$[30] = active;
			$[31] = resetTicketFilters;
			$[32] = t;
			$[33] = t4;
		} else t4 = $[33];
		t5 = menus.map((menu) => {
			const currentLabel = menu.items.find((item_1) => item_1.id === filters[menu.key])?.label ?? menu.items[0]?.label ?? "";
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Menu, {
				open: openFilter === menu.key,
				items: menu.items,
				selectedId: filters[menu.key],
				onClose: () => setTicketFilterMenu(null),
				onSelect: (value) => setTicketFilters({ [menu.key]: value }),
				portal: true,
				minWidthFromAnchor: true,
				dense: true,
				anchor: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(_deepseek_ai_dsh_client_ui_primitives.Button, {
					size: "sm",
					variant: "outline",
					"aria-label": `${menu.label}: ${currentLabel}`,
					"aria-haspopup": "menu",
					"aria-expanded": openFilter === menu.key,
					onClick: () => setTicketFilterMenu(openFilter === menu.key ? null : menu.key),
					children: [currentLabel, /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconChevronDownOutlineRegular, { size: 14 })]
				})
			}, menu.key);
		});
		$[7] = active;
		$[8] = filters;
		$[9] = openFilter;
		$[10] = projects.data;
		$[11] = resetTicketFilters;
		$[12] = setTicketFilterMenu;
		$[13] = setTicketFilters;
		$[14] = t;
		$[15] = t2;
		$[16] = t3;
		$[17] = t4;
		$[18] = t5;
	} else {
		t2 = $[15];
		t3 = $[16];
		t4 = $[17];
		t5 = $[18];
	}
	let t6;
	if ($[34] !== setTicketFilters) {
		t6 = (event_0) => setTicketFilters({ hasPrOnly: event_0.currentTarget.checked });
		$[34] = setTicketFilters;
		$[35] = t6;
	} else t6 = $[35];
	let t7;
	if ($[36] !== filters.hasPrOnly || $[37] !== t6) {
		t7 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
			type: "checkbox",
			checked: filters.hasPrOnly,
			onChange: t6,
			className: "accent-(--dsw-alias-state-business-primary)"
		});
		$[36] = filters.hasPrOnly;
		$[37] = t6;
		$[38] = t7;
	} else t7 = $[38];
	let t8;
	if ($[39] !== t) {
		t8 = t("ticketHasPrOnly");
		$[39] = t;
		$[40] = t8;
	} else t8 = $[40];
	let t9;
	if ($[41] !== t7 || $[42] !== t8) {
		t9 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
			className: "flex h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap text-xs text-(--dsw-alias-label-secondary)",
			children: [t7, t8]
		});
		$[41] = t7;
		$[42] = t8;
		$[43] = t9;
	} else t9 = $[43];
	let t10;
	if ($[44] !== t2 || $[45] !== t3 || $[46] !== t4 || $[47] !== t5 || $[48] !== t9) {
		t10 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: t2,
			children: [
				t3,
				t4,
				t5,
				t9
			]
		});
		$[44] = t2;
		$[45] = t3;
		$[46] = t4;
		$[47] = t5;
		$[48] = t9;
		$[49] = t10;
	} else t10 = $[49];
	return t10;
}
function _temp4$2(item_0) {
	return {
		id: item_0.id,
		label: item_0.name
	};
}
function _temp3$3(item) {
	return Boolean(item.remoteUrl) && item.available !== false;
}
function _temp2$8() {
	return getApiSupermeshProject();
}
function _temp$12(state) {
	return state.ticket;
}
// src/client/pages/ticket/components/summary.tsx
function Summary$1(t0) {
	const $ = (0, react_compiler_runtime.c)(42);
	const { filters } = t0;
	const { t } = useTranslation();
	const { setTicketFilters } = useActions();
	const selected = useStore(_temp$11);
	let t1;
	let t2;
	let t3;
	if ($[0] !== filters) {
		const params = Object.fromEntries(Object.entries(filters).filter(_temp2$7));
		t2 = _tanstack_react_query.useQuery;
		t1 = keys.ticketCountFiltered(params);
		t3 = () => getApiSupermeshTicketCount(params);
		$[0] = filters;
		$[1] = t1;
		$[2] = t2;
		$[3] = t3;
	} else {
		t1 = $[1];
		t2 = $[2];
		t3 = $[3];
	}
	let t4;
	if ($[4] !== t1 || $[5] !== t3) {
		t4 = {
			queryKey: t1,
			queryFn: t3,
			refetchInterval: 3e4,
			placeholderData: _tanstack_react_query.keepPreviousData
		};
		$[4] = t1;
		$[5] = t3;
		$[6] = t4;
	} else t4 = $[6];
	const data = t2(t4).data;
	let t5;
	if ($[7] !== t) {
		t5 = t("ticketSummaryAll");
		$[7] = t;
		$[8] = t5;
	} else t5 = $[8];
	const t6 = data?.all ?? 0;
	let t7;
	if ($[9] !== t5 || $[10] !== t6) {
		t7 = {
			value: "all",
			label: t5,
			count: t6,
			color: "var(--dsw-alias-label-primary)"
		};
		$[9] = t5;
		$[10] = t6;
		$[11] = t7;
	} else t7 = $[11];
	let t8;
	if ($[12] !== t) {
		t8 = t("overviewInProgress");
		$[12] = t;
		$[13] = t8;
	} else t8 = $[13];
	const t9 = data?.inProgress ?? 0;
	let t10;
	if ($[14] !== t8 || $[15] !== t9) {
		t10 = {
			value: "in_progress",
			label: t8,
			count: t9,
			color: "var(--dsw-alias-state-business-primary)"
		};
		$[14] = t8;
		$[15] = t9;
		$[16] = t10;
	} else t10 = $[16];
	let t11;
	if ($[17] !== t) {
		t11 = t("overviewCompleted");
		$[17] = t;
		$[18] = t11;
	} else t11 = $[18];
	const t12 = data?.completed ?? 0;
	let t13;
	if ($[19] !== t11 || $[20] !== t12) {
		t13 = {
			value: "completed",
			label: t11,
			count: t12,
			color: "var(--dsw-alias-state-success-primary)"
		};
		$[19] = t11;
		$[20] = t12;
		$[21] = t13;
	} else t13 = $[21];
	let t14;
	if ($[22] !== t) {
		t14 = t("overviewBlocked");
		$[22] = t;
		$[23] = t14;
	} else t14 = $[23];
	const t15 = data?.blocked ?? 0;
	let t16;
	if ($[24] !== t14 || $[25] !== t15) {
		t16 = {
			value: "blocked",
			label: t14,
			count: t15,
			color: "var(--dsw-alias-state-error-primary)"
		};
		$[24] = t14;
		$[25] = t15;
		$[26] = t16;
	} else t16 = $[26];
	let t17;
	if ($[27] !== t10 || $[28] !== t13 || $[29] !== t16 || $[30] !== t7) {
		t17 = [
			t7,
			t10,
			t13,
			t16
		];
		$[27] = t10;
		$[28] = t13;
		$[29] = t16;
		$[30] = t7;
		$[31] = t17;
	} else t17 = $[31];
	const cards = t17;
	let t18;
	if ($[32] !== t) {
		t18 = t("ticketSummary");
		$[32] = t;
		$[33] = t18;
	} else t18 = $[33];
	let t19;
	if ($[34] !== cards || $[35] !== selected || $[36] !== setTicketFilters || $[37] !== t) {
		t19 = cards.map((card) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
			type: "button",
			"aria-pressed": selected === card.value,
			onClick: () => setTicketFilters({ status: card.value }),
			className: `flex min-w-0 cursor-pointer flex-col gap-2 rounded-2xl border bg-(--dsw-alias-bg-layer-1) px-4 py-3.5 text-left outline-none transition-colors hover:bg-(--dsw-alias-card-fill) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--dsw-alias-state-business-primary) ${selected === card.value ? "border-(--dsw-alias-state-business-primary)" : "border-(--dsw-alias-border-l3)"}`,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				className: "flex items-center gap-2 text-xs leading-5 text-(--dsw-alias-label-secondary)",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "size-1.5 rounded-full",
					style: { background: card.color }
				}), card.label]
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				className: "text-[26px] leading-8 font-semibold tracking-tight tabular-nums",
				children: [card.count, /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "ml-2 text-xs font-normal text-(--dsw-alias-label-tertiary)",
					children: t("ticketItemsUnit")
				})]
			})]
		}, card.value));
		$[34] = cards;
		$[35] = selected;
		$[36] = setTicketFilters;
		$[37] = t;
		$[38] = t19;
	} else t19 = $[38];
	let t20;
	if ($[39] !== t18 || $[40] !== t19) {
		t20 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "grid grid-cols-2 gap-3 @min-[740px]:grid-cols-4",
			role: "group",
			"aria-label": t18,
			children: t19
		});
		$[39] = t18;
		$[40] = t19;
		$[41] = t20;
	} else t20 = $[41];
	return t20;
}
function _temp2$7(t0) {
	const [, value] = t0;
	return value !== void 0 && value !== "";
}
function _temp$11(state) {
	return state.ticket.filters.status;
}
function Ticket() {
	const $ = (0, react_compiler_runtime.c)(118);
	const { t } = useTranslation();
	const filters = useStore(_temp$10);
	const { resetTicketFilters } = useActions();
	let t0;
	if ($[0] !== filters.query) {
		t0 = filters.query.trim();
		$[0] = filters.query;
		$[1] = t0;
	} else t0 = $[1];
	const debouncedQuery = useDebouncedValue(t0);
	const [page, setPage] = (0, react.useState)(1);
	let t1;
	if ($[2] === Symbol.for("react.memo_cache_sentinel")) {
		t1 = () => {
			setPage(1);
		};
		$[2] = t1;
	} else t1 = $[2];
	let t2;
	if ($[3] !== debouncedQuery || $[4] !== filters.channel || $[5] !== filters.hasPrOnly || $[6] !== filters.projectId || $[7] !== filters.status) {
		t2 = [
			debouncedQuery,
			filters.channel,
			filters.projectId,
			filters.status,
			filters.hasPrOnly
		];
		$[3] = debouncedQuery;
		$[4] = filters.channel;
		$[5] = filters.hasPrOnly;
		$[6] = filters.projectId;
		$[7] = filters.status;
		$[8] = t2;
	} else t2 = $[8];
	(0, react.useEffect)(t1, t2);
	const t3 = debouncedQuery || void 0;
	const t4 = filters.channel === "all" ? void 0 : filters.channel;
	const t5 = filters.projectId === "all" ? void 0 : filters.projectId;
	const t6 = filters.hasPrOnly ? "true" : void 0;
	let countFilters;
	let params;
	let t7;
	let t8;
	if ($[9] !== filters.status || $[10] !== page || $[11] !== t3 || $[12] !== t4 || $[13] !== t5 || $[14] !== t6) {
		countFilters = {
			query: t3,
			channel: t4,
			projectId: t5,
			hasPrOnly: t6
		};
		const query = {
			...countFilters,
			status: filters.status === "all" ? void 0 : filters.status
		};
		params = Object.fromEntries(Object.entries(query).filter(_temp2$6));
		t8 = _tanstack_react_query.useQuery;
		t7 = keys.ticketPage(page, 8, query);
		$[9] = filters.status;
		$[10] = page;
		$[11] = t3;
		$[12] = t4;
		$[13] = t5;
		$[14] = t6;
		$[15] = countFilters;
		$[16] = params;
		$[17] = t7;
		$[18] = t8;
	} else {
		countFilters = $[15];
		params = $[16];
		t7 = $[17];
		t8 = $[18];
	}
	let t9;
	if ($[19] !== page || $[20] !== params) {
		t9 = () => getApiSupermeshTicket({
			...params,
			page: String(page),
			pageSize: String(8)
		});
		$[19] = page;
		$[20] = params;
		$[21] = t9;
	} else t9 = $[21];
	let t10;
	if ($[22] !== t7 || $[23] !== t9) {
		t10 = {
			queryKey: t7,
			queryFn: t9,
			refetchInterval: 3e4,
			placeholderData: _tanstack_react_query.keepPreviousData
		};
		$[22] = t7;
		$[23] = t9;
		$[24] = t10;
	} else t10 = $[24];
	const ticket = t8(t10);
	let content;
	let current;
	let error;
	let loading;
	let pageCount;
	let t11;
	let t12;
	let t13;
	let t14;
	let t15;
	let t16;
	let t17;
	let t18;
	let t19;
	let total;
	if ($[25] !== countFilters || $[26] !== debouncedQuery || $[27] !== filters.channel || $[28] !== filters.hasPrOnly || $[29] !== filters.projectId || $[30] !== filters.status || $[31] !== page || $[32] !== resetTicketFilters || $[33] !== t || $[34] !== ticket.data?.data || $[35] !== ticket.data?.total || $[36] !== ticket.dataUpdatedAt || $[37] !== ticket.error || $[38] !== ticket.isLoading) {
		const tickets = ticket.data?.data ?? [];
		total = ticket.data?.total ?? 0;
		pageCount = Math.max(1, Math.ceil(total / 8));
		current = Math.min(page, pageCount);
		error = ticket.error;
		loading = ticket.isLoading;
		let t20;
		if ($[54] !== ticket.dataUpdatedAt) {
			t20 = ticket.dataUpdatedAt ? new Date(ticket.dataUpdatedAt).toISOString() : null;
			$[54] = ticket.dataUpdatedAt;
			$[55] = t20;
		} else t20 = $[55];
		const refreshedAt = t20;
		const filtered = Boolean(debouncedQuery || filters.channel !== "all" || filters.projectId !== "all" || filters.status !== "all" || filters.hasPrOnly);
		if (error) {
			const t21 = error instanceof Error ? error.message : "任务列表加载失败";
			let t22;
			if ($[56] !== t21) {
				t22 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					role: "alert",
					className: "m-0 px-4 py-6 text-xs text-(--dsw-alias-state-error-primary)",
					children: t21
				});
				$[56] = t21;
				$[57] = t22;
			} else t22 = $[57];
			content = t22;
		} else if (loading) {
			let t21;
			if ($[58] === Symbol.for("react.memo_cache_sentinel")) {
				t21 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					role: "status",
					className: "m-0 px-4 py-6 text-xs leading-5 text-(--dsw-alias-label-secondary)",
					children: "正在载入任务列表…"
				});
				$[58] = t21;
			} else t21 = $[58];
			content = t21;
		} else if (total) {
			let t21;
			if ($[59] !== refreshedAt) {
				t21 = (task) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Row$1, {
					task,
					refreshedAt,
					className: "px-4"
				}, task.id);
				$[59] = refreshedAt;
				$[60] = t21;
			} else t21 = $[60];
			content = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
				className: "m-0 list-none p-0",
				children: tickets.map(t21)
			});
		} else {
			const t21 = filtered ? "ticketFilteredEmpty" : "overviewTasksEmpty";
			let t22;
			if ($[61] !== t || $[62] !== t21) {
				t22 = t(t21);
				$[61] = t;
				$[62] = t21;
				$[63] = t22;
			} else t22 = $[63];
			const t23 = filtered ? "ticketFilteredEmptyDescription" : "overviewTasksEmptyDescription";
			let t24;
			if ($[64] !== t || $[65] !== t23) {
				t24 = t(t23);
				$[64] = t;
				$[65] = t23;
				$[66] = t24;
			} else t24 = $[66];
			let t25;
			if ($[67] === Symbol.for("react.memo_cache_sentinel")) {
				t25 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TasksIcon, {
					width: 24,
					height: 24
				});
				$[67] = t25;
			} else t25 = $[67];
			let t26;
			if ($[68] !== filtered || $[69] !== resetTicketFilters || $[70] !== t) {
				t26 = filtered && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
					size: "sm",
					variant: "outline",
					onClick: resetTicketFilters,
					children: t("triggerReset")
				});
				$[68] = filtered;
				$[69] = resetTicketFilters;
				$[70] = t;
				$[71] = t26;
			} else t26 = $[71];
			let t27;
			if ($[72] !== t22 || $[73] !== t24 || $[74] !== t26) {
				t27 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Empty, {
					className: "!min-h-0 !gap-3 !py-6",
					title: t22,
					description: t24,
					icon: t25,
					children: t26
				});
				$[72] = t22;
				$[73] = t24;
				$[74] = t26;
				$[75] = t27;
			} else t27 = $[75];
			content = t27;
		}
		t16 = "@container flex min-w-0 flex-col gap-5 pb-10";
		if ($[76] !== t) {
			t17 = t("tabTickets");
			$[76] = t;
			$[77] = t17;
		} else t17 = $[77];
		let t21;
		if ($[78] !== t) {
			t21 = t("ticketTitle");
			$[78] = t;
			$[79] = t21;
		} else t21 = $[79];
		let t22;
		if ($[80] !== t21) {
			t22 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
				className: "m-0 text-base leading-6 font-medium",
				children: t21
			});
			$[80] = t21;
			$[81] = t22;
		} else t22 = $[81];
		let t23;
		if ($[82] !== t) {
			t23 = t("ticketListDescription");
			$[82] = t;
			$[83] = t23;
		} else t23 = $[83];
		let t24;
		if ($[84] !== t23) {
			t24 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: "m-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-secondary)",
				children: t23
			});
			$[84] = t23;
			$[85] = t24;
		} else t24 = $[85];
		if ($[86] !== t22 || $[87] !== t24) {
			t18 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("header", {
				className: "flex flex-wrap items-start justify-between gap-3",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [t22, t24] })
			});
			$[86] = t22;
			$[87] = t24;
			$[88] = t18;
		} else t18 = $[88];
		if ($[89] !== countFilters) {
			t19 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Summary$1, { filters: countFilters });
			$[89] = countFilters;
			$[90] = t19;
		} else t19 = $[90];
		t14 = "flex flex-col gap-3";
		if ($[91] === Symbol.for("react.memo_cache_sentinel")) {
			t15 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Filters$1, {});
			$[91] = t15;
		} else t15 = $[91];
		t13 = "flex flex-wrap items-center justify-between gap-2 text-xs text-(--dsw-alias-label-tertiary)";
		t11 = "status";
		t12 = t("ticketResultCount", {
			count: tickets.length,
			total
		});
		$[25] = countFilters;
		$[26] = debouncedQuery;
		$[27] = filters.channel;
		$[28] = filters.hasPrOnly;
		$[29] = filters.projectId;
		$[30] = filters.status;
		$[31] = page;
		$[32] = resetTicketFilters;
		$[33] = t;
		$[34] = ticket.data?.data;
		$[35] = ticket.data?.total;
		$[36] = ticket.dataUpdatedAt;
		$[37] = ticket.error;
		$[38] = ticket.isLoading;
		$[39] = content;
		$[40] = current;
		$[41] = error;
		$[42] = loading;
		$[43] = pageCount;
		$[44] = t11;
		$[45] = t12;
		$[46] = t13;
		$[47] = t14;
		$[48] = t15;
		$[49] = t16;
		$[50] = t17;
		$[51] = t18;
		$[52] = t19;
		$[53] = total;
	} else {
		content = $[39];
		current = $[40];
		error = $[41];
		loading = $[42];
		pageCount = $[43];
		t11 = $[44];
		t12 = $[45];
		t13 = $[46];
		t14 = $[47];
		t15 = $[48];
		t16 = $[49];
		t17 = $[50];
		t18 = $[51];
		t19 = $[52];
		total = $[53];
	}
	let t20;
	if ($[92] !== t11 || $[93] !== t12) {
		t20 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			role: t11,
			children: t12
		});
		$[92] = t11;
		$[93] = t12;
		$[94] = t20;
	} else t20 = $[94];
	let t21;
	if ($[95] !== t13 || $[96] !== t20) {
		t21 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: t13,
			children: t20
		});
		$[95] = t13;
		$[96] = t20;
		$[97] = t21;
	} else t21 = $[97];
	let t22;
	if ($[98] !== content) {
		t22 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "overflow-hidden rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)",
			children: content
		});
		$[98] = content;
		$[99] = t22;
	} else t22 = $[99];
	let t23;
	if ($[100] !== current || $[101] !== error || $[102] !== loading || $[103] !== pageCount || $[104] !== total) {
		t23 = !error && !loading && total > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Pagination, {
			page: current,
			pageCount,
			onChange: setPage
		});
		$[100] = current;
		$[101] = error;
		$[102] = loading;
		$[103] = pageCount;
		$[104] = total;
		$[105] = t23;
	} else t23 = $[105];
	let t24;
	if ($[106] !== t14 || $[107] !== t15 || $[108] !== t21 || $[109] !== t22 || $[110] !== t23) {
		t24 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: t14,
			children: [
				t15,
				t21,
				t22,
				t23
			]
		});
		$[106] = t14;
		$[107] = t15;
		$[108] = t21;
		$[109] = t22;
		$[110] = t23;
		$[111] = t24;
	} else t24 = $[111];
	let t25;
	if ($[112] !== t16 || $[113] !== t17 || $[114] !== t18 || $[115] !== t19 || $[116] !== t24) {
		t25 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
			className: t16,
			"aria-label": t17,
			children: [
				t18,
				t19,
				t24
			]
		});
		$[112] = t16;
		$[113] = t17;
		$[114] = t18;
		$[115] = t19;
		$[116] = t24;
		$[117] = t25;
	} else t25 = $[117];
	return t25;
}
function _temp2$6(t0) {
	const [, value] = t0;
	return value !== void 0;
}
function _temp$10(state) {
	return state.ticket.filters;
}
// src/client/pages/trigger/detail/components/answer-box.tsx
/**
* 话题详情里的回答区：只在本话题确有 pending 的 ask 时出现。
* 与概览的「待答问题」共用同一个回答接口，避免两处行为不一致。
*/
function AnswerBox(t0) {
	const $ = (0, react_compiler_runtime.c)(27);
	const { threadId } = t0;
	const client = (0, _tanstack_react_query.useQueryClient)();
	let t1;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t1 = {
			queryKey: keys.pending,
			queryFn: _temp$9,
			refetchInterval: 15e3
		};
		$[0] = t1;
	} else t1 = $[0];
	const { data: pending } = (0, _tanstack_react_query.useQuery)(t1);
	let t2;
	if ($[1] !== client) {
		t2 = {
			mutationFn: _temp2$5,
			onSettled: () => client.invalidateQueries({ queryKey: keys.pending })
		};
		$[1] = client;
		$[2] = t2;
	} else t2 = $[2];
	const answer = (0, _tanstack_react_query.useMutation)(t2);
	const [failure, setFailure] = (0, react.useState)(null);
	let t3;
	if ($[3] !== pending || $[4] !== threadId) {
		t3 = pending?.find((message) => message.kind === "ask" && message.threadId === threadId);
		$[3] = pending;
		$[4] = threadId;
		$[5] = t3;
	} else t3 = $[5];
	const ask = t3;
	if (!ask) return null;
	let t4;
	if ($[6] !== answer || $[7] !== ask.id) {
		t4 = (text) => {
			setFailure(null);
			answer.mutateAsync({
				id: ask.id,
				answer: text
			}).then((result) => {
				if (!result || result.id !== ask.id || result.answeredBy !== "user") throw new Error("答复提交失败，问题可能已处理");
			}).catch((error) => {
				setFailure(error instanceof Error ? error.message : "答复提交失败");
			});
		};
		$[6] = answer;
		$[7] = ask.id;
		$[8] = t4;
	} else t4 = $[8];
	const submit = t4;
	let t5;
	if ($[9] === Symbol.for("react.memo_cache_sentinel")) {
		t5 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
			className: "m-0 text-sm font-medium",
			children: "回答待答问题"
		});
		$[9] = t5;
	} else t5 = $[9];
	let t6;
	if ($[10] !== ask.message) {
		t6 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "m-0 mt-2 whitespace-pre-wrap text-xs leading-5 text-(--dsw-alias-label-secondary)",
			children: ask.message
		});
		$[10] = ask.message;
		$[11] = t6;
	} else t6 = $[11];
	let t7;
	if ($[12] !== submit) {
		t7 = (event) => {
			event.preventDefault();
			const form = event.currentTarget;
			submit(String(new FormData(form).get("answer") ?? ""));
		};
		$[12] = submit;
		$[13] = t7;
	} else t7 = $[13];
	let t8;
	let t9;
	if ($[14] !== answer.isPending) {
		t8 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
			name: "answer",
			required: true,
			"aria-label": "答复内容",
			disabled: answer.isPending
		});
		t9 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
			type: "submit",
			size: "sm",
			variant: "primary",
			disabled: answer.isPending,
			children: "提交答复"
		});
		$[14] = answer.isPending;
		$[15] = t8;
		$[16] = t9;
	} else {
		t8 = $[15];
		t9 = $[16];
	}
	let t10;
	if ($[17] !== t7 || $[18] !== t8 || $[19] !== t9) {
		t10 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
			className: "mt-3 flex flex-col gap-2",
			onSubmit: t7,
			children: [t8, t9]
		});
		$[17] = t7;
		$[18] = t8;
		$[19] = t9;
		$[20] = t10;
	} else t10 = $[20];
	let t11;
	if ($[21] !== failure) {
		t11 = failure && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			className: "m-0 mt-2 text-xs text-(--dsw-alias-state-error-primary)",
			children: failure
		});
		$[21] = failure;
		$[22] = t11;
	} else t11 = $[22];
	let t12;
	if ($[23] !== t10 || $[24] !== t11 || $[25] !== t6) {
		t12 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
			className: "rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-4",
			children: [
				t5,
				t6,
				t10,
				t11
			]
		});
		$[23] = t10;
		$[24] = t11;
		$[25] = t6;
		$[26] = t12;
	} else t12 = $[26];
	return t12;
}
function _temp2$5(input) {
	return postApiSupermeshAskIdAnswer({ id: encodeURIComponent(input.id) }, { answer: input.answer });
}
function _temp$9() {
	return getApiSupermeshPending();
}
// src/client/pages/trigger/model.ts
const KINDS = {
	comment: "triggerKindComment",
	open: "triggerKindOpen",
	close: "triggerKindClose",
	ci: "triggerKindCi",
	push: "triggerKindPush"
};
const STATUSES = {
	"pending": {
		label: "triggerPending",
		tone: "info"
	},
	"done": {
		label: "triggerDone",
		tone: "success"
	},
	"stalled": {
		label: "triggerStalled",
		tone: "danger"
	},
	"not-delivered": {
		label: "triggerNotDelivered",
		tone: "quiet"
	}
};
function sourceHref(channel, url) {
	if (channel === "feishu" || !url || !URL.canParse(url)) return void 0;
	const parsed = new URL(url);
	return ["http:", "https:"].includes(parsed.protocol) && !parsed.username && !parsed.password ? parsed.href : void 0;
}
function deliveryStatus(record) {
	if (record.deliveries.some((delivery) => delivery.status === "stalled")) return "stalled";
	if (record.deliveries.some((delivery) => delivery.status === "pending")) return "pending";
	return record.deliveries.length ? "done" : "not-delivered";
}
function groupTopics(records) {
	const grouped = /* @__PURE__ */ new Map();
	for (const record of records) {
		const events = grouped.get(record.thread.id) ?? [];
		events.push(record);
		grouped.set(record.thread.id, events);
	}
	return [...grouped.values()].map((events) => {
		events.sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || b.id.localeCompare(a.id));
		return {
			latest: events[0],
			events
		};
	}).sort((a, b) => Date.parse(b.latest.at) - Date.parse(a.latest.at) || b.latest.id.localeCompare(a.latest.id));
}
const TRIAGE = {
	pending: "triggerTriagePending",
	claimed: "triggerTriageClaimed",
	ignored: "triggerTriageIgnored"
};
const THREAD_KINDS = {
	issue: "triggerTopicIssue",
	pull: "triggerTopicPull",
	chat: "triggerTopicChat",
	ci: "triggerTopicCi"
};
function recordsOf(source) {
	const { project, trigger, thread, subscription, delivery } = source;
	if (!project || !trigger || !thread || !subscription || !delivery) return [];
	return trigger.flatMap((item) => {
		const topic = thread.find((row) => row.id === item.threadId);
		if (!topic) return [];
		return [{
			id: item.id,
			channel: item.channelId,
			kind: item.kind,
			actor: item.actorName ?? "",
			human: Boolean(item.human),
			mentioned: Boolean(item.mentioned),
			text: item.text,
			at: item.at,
			ref: item.ref ?? void 0,
			url: item.url ?? void 0,
			thread: {
				id: topic.id,
				kind: topic.kind,
				ref: topic.refId,
				title: topic.title,
				triage: topic.triage,
				project: project.find((row) => row.id === topic.projectId)?.name,
				url: topic.url ?? void 0
			},
			tickets: subscription.filter((link) => link.threadId === topic.id).map((link) => link.ticketId),
			deliveries: delivery.filter((message) => message.triggerId === item.id).map((message) => ({
				target: message.type,
				project: project.find((row) => row.id === message.projectId)?.name,
				status: message.status,
				read: Boolean(message.readAt),
				attempts: message.deliveryAttempts,
				error: message.deliveryError ?? void 0
			}))
		}];
	});
}
// src/client/pages/trigger/detail/components/event.tsx
function Event$1(t0) {
	const $ = (0, react_compiler_runtime.c)(99);
	const { event } = t0;
	const ctx = useDshContext();
	const { t } = useTranslation();
	const [expanded, setExpanded] = (0, react.useState)(false);
	const bodyId = (0, react.useId)();
	let copiedLabel;
	let copyLabel;
	let t1;
	if ($[0] !== ctx.locale) {
		const common = ctx.locale.bind("common");
		copyLabel = common("copy");
		copiedLabel = common("copied");
		t1 = common("markdown.footnotes");
		$[0] = ctx.locale;
		$[1] = copiedLabel;
		$[2] = copyLabel;
		$[3] = t1;
	} else {
		copiedLabel = $[1];
		copyLabel = $[2];
		t1 = $[3];
	}
	const footnotes = t1;
	let t2;
	if ($[4] !== copiedLabel || $[5] !== copyLabel) {
		t2 = {
			copyLabel,
			copiedLabel
		};
		$[4] = copiedLabel;
		$[5] = copyLabel;
		$[6] = t2;
	} else t2 = $[6];
	let t3;
	if ($[7] !== footnotes || $[8] !== t2) {
		t3 = {
			code: t2,
			footnotes
		};
		$[7] = footnotes;
		$[8] = t2;
		$[9] = t3;
	} else t3 = $[9];
	const labels = t3;
	let t4;
	if ($[10] !== event.channel || $[11] !== event.url) {
		t4 = sourceHref(event.channel, event.url);
		$[10] = event.channel;
		$[11] = event.url;
		$[12] = t4;
	} else t4 = $[12];
	const href = t4;
	let t10;
	let t11;
	let t5;
	let t6;
	let t7;
	let t8;
	let t9;
	if ($[13] !== bodyId || $[14] !== event.actor || $[15] !== event.at || $[16] !== event.deliveries || $[17] !== event.human || $[18] !== event.kind || $[19] !== event.mentioned || $[20] !== event.skipped || $[21] !== event.text || $[22] !== expanded || $[23] !== href || $[24] !== labels || $[25] !== t) {
		const targets = {
			main: "graphOrchestrator",
			project: "triggerProjectAgent",
			supervisor: "graphSupervisor",
			worker: "triggerWorkerAgent",
			user: "triggerUser"
		};
		t10 = "relative min-w-0 border-l border-(--dsw-alias-border-l3) pb-6 pl-5 last:pb-0";
		if ($[33] === Symbol.for("react.memo_cache_sentinel")) {
			t11 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "absolute top-1.5 --left-[3.5px] size-1.5 rounded-full bg-(--dsw-alias-state-business-primary)",
				"aria-hidden": "true"
			});
			$[33] = t11;
		} else t11 = $[33];
		t5 = "min-w-0 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-4";
		let t12;
		if ($[34] !== event.actor) {
			t12 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "font-medium",
				children: event.actor
			});
			$[34] = event.actor;
			$[35] = t12;
		} else t12 = $[35];
		const t13 = KINDS[event.kind];
		let t14;
		if ($[36] !== t || $[37] !== t13) {
			t14 = t(t13);
			$[36] = t;
			$[37] = t13;
			$[38] = t14;
		} else t14 = $[38];
		let t15;
		if ($[39] !== t14) {
			t15 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
				tone: "neutral",
				children: t14
			});
			$[39] = t14;
			$[40] = t15;
		} else t15 = $[40];
		let t16;
		if ($[41] !== event.mentioned || $[42] !== t) {
			t16 = event.mentioned && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
				tone: "info",
				children: t("triggerMentioned")
			});
			$[41] = event.mentioned;
			$[42] = t;
			$[43] = t16;
		} else t16 = $[43];
		let t17;
		if ($[44] !== event.human || $[45] !== t) {
			t17 = !event.human && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "text-(--dsw-alias-label-tertiary)",
				children: t("triggerAutomated")
			});
			$[44] = event.human;
			$[45] = t;
			$[46] = t17;
		} else t17 = $[46];
		let t18;
		if ($[47] !== t12 || $[48] !== t15 || $[49] !== t16 || $[50] !== t17) {
			t18 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "flex flex-wrap items-center gap-2",
				children: [
					t12,
					t15,
					t16,
					t17
				]
			});
			$[47] = t12;
			$[48] = t15;
			$[49] = t16;
			$[50] = t17;
			$[51] = t18;
		} else t18 = $[51];
		let t19;
		if ($[52] !== bodyId || $[53] !== event.text || $[54] !== expanded || $[55] !== t) {
			t19 = event.text && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
				size: "sm",
				variant: "ghost",
				"aria-expanded": expanded,
				"aria-controls": bodyId,
				onClick: () => setExpanded(_temp$8),
				children: t(expanded ? "triggerCollapseBody" : "triggerExpandBody")
			});
			$[52] = bodyId;
			$[53] = event.text;
			$[54] = expanded;
			$[55] = t;
			$[56] = t19;
		} else t19 = $[56];
		let t20;
		if ($[57] !== event.kind || $[58] !== href || $[59] !== t) {
			t20 = href && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("a", {
				href,
				target: "_blank",
				rel: "noopener noreferrer",
				title: t("triggerSampleLink"),
				className: "text-[11px] text-(--dsw-alias-state-business-primary) underline-offset-4 hover:underline focus-visible:underline",
				children: [
					t(event.kind === "comment" ? "triggerOpenComment" : "triggerOpenEvent"),
					" ",
					"↗"
				]
			});
			$[57] = event.kind;
			$[58] = href;
			$[59] = t;
			$[60] = t20;
		} else t20 = $[60];
		const t21 = event.at;
		const t22 = event.at;
		let t23;
		if ($[61] !== event.at) {
			t23 = event.at.slice(0, 10);
			$[61] = event.at;
			$[62] = t23;
		} else t23 = $[62];
		let t24;
		if ($[63] !== event.at) {
			t24 = event.at.slice(11, 16);
			$[63] = event.at;
			$[64] = t24;
		} else t24 = $[64];
		let t25;
		if ($[65] !== event.at || $[66] !== t23 || $[67] !== t24) {
			t25 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("time", {
				dateTime: t21,
				title: t22,
				className: "text-[11px] text-(--dsw-alias-label-tertiary) tabular-nums",
				children: [
					t23,
					" ",
					"·",
					" ",
					t24
				]
			});
			$[65] = event.at;
			$[66] = t23;
			$[67] = t24;
			$[68] = t25;
		} else t25 = $[68];
		let t26;
		if ($[69] !== t19 || $[70] !== t20 || $[71] !== t25) {
			t26 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "flex flex-wrap items-center gap-3",
				children: [
					t19,
					t20,
					t25
				]
			});
			$[69] = t19;
			$[70] = t20;
			$[71] = t25;
			$[72] = t26;
		} else t26 = $[72];
		if ($[73] !== t18 || $[74] !== t26) {
			t6 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
				className: "flex flex-wrap items-center justify-between gap-2 text-xs",
				children: [t18, t26]
			});
			$[73] = t18;
			$[74] = t26;
			$[75] = t6;
		} else t6 = $[75];
		if ($[76] !== bodyId || $[77] !== event.text || $[78] !== expanded || $[79] !== labels) {
			t7 = event.text && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				id: bodyId,
				hidden: !expanded,
				className: "my-3 min-w-0 text-[13px] leading-6 text-(--dsw-alias-label-primary) [overflow-wrap:anywhere]",
				children: expanded && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.MarkdownText, {
					text: event.text,
					labels
				})
			});
			$[76] = bodyId;
			$[77] = event.text;
			$[78] = expanded;
			$[79] = labels;
			$[80] = t7;
		} else t7 = $[80];
		let t27;
		if ($[81] !== t) {
			t27 = t("triggerDelivery");
			$[81] = t;
			$[82] = t27;
		} else t27 = $[82];
		if ($[83] !== t27) {
			t8 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "mt-3 flex flex-wrap items-center gap-2 border-t border-(--dsw-alias-border-l3) pt-3 text-xs text-(--dsw-alias-label-secondary)",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t27 })
			});
			$[83] = t27;
			$[84] = t8;
		} else t8 = $[84];
		t9 = event.deliveries.length ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
			className: "m-0 mt-2 flex list-none flex-col gap-2 p-0",
			children: event.deliveries.map((delivery, index) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
				className: "text-xs leading-5",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center gap-2",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t(targets[delivery.target]) }),
							delivery.project && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "break-all text-(--dsw-alias-label-tertiary)",
								children: delivery.project
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
								tone: STATUSES[delivery.status].tone,
								children: t(STATUSES[delivery.status].label)
							})
						]
					}),
					delivery.status === "pending" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "block text-[11px] text-(--dsw-alias-label-secondary)",
						children: t(delivery.read ? "triggerReadPending" : "triggerQueued")
					}),
					delivery.error && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
						className: "m-0 mt-1 text-[11px] text-(--dsw-alias-state-error-primary)",
						children: [
							delivery.error,
							" ",
							"·",
							" ",
							t("triggerAttempts", { count: delivery.attempts })
						]
					})
				]
			}, `${delivery.target}-${delivery.project ?? index}`))
		}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "mb-0 mt-2 text-xs leading-5 text-(--dsw-alias-label-secondary)",
			children: t(event.skipped === "ignored" ? "triggerSkipIgnored" : event.skipped === "not-mentioned" ? "triggerSkipMention" : "triggerNoDelivery")
		});
		$[13] = bodyId;
		$[14] = event.actor;
		$[15] = event.at;
		$[16] = event.deliveries;
		$[17] = event.human;
		$[18] = event.kind;
		$[19] = event.mentioned;
		$[20] = event.skipped;
		$[21] = event.text;
		$[22] = expanded;
		$[23] = href;
		$[24] = labels;
		$[25] = t;
		$[26] = t10;
		$[27] = t11;
		$[28] = t5;
		$[29] = t6;
		$[30] = t7;
		$[31] = t8;
		$[32] = t9;
	} else {
		t10 = $[26];
		t11 = $[27];
		t5 = $[28];
		t6 = $[29];
		t7 = $[30];
		t8 = $[31];
		t9 = $[32];
	}
	let t12;
	if ($[85] !== event.ref || $[86] !== t) {
		t12 = event.ref && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
			className: "mb-0 mt-3 break-all text-[11px] text-(--dsw-alias-label-secondary)",
			children: [
				t("triggerRef"),
				":",
				" ",
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("code", { children: event.ref })
			]
		});
		$[85] = event.ref;
		$[86] = t;
		$[87] = t12;
	} else t12 = $[87];
	let t13;
	if ($[88] !== t12 || $[89] !== t5 || $[90] !== t6 || $[91] !== t7 || $[92] !== t8 || $[93] !== t9) {
		t13 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("article", {
			className: t5,
			children: [
				t6,
				t7,
				t8,
				t9,
				t12
			]
		});
		$[88] = t12;
		$[89] = t5;
		$[90] = t6;
		$[91] = t7;
		$[92] = t8;
		$[93] = t9;
		$[94] = t13;
	} else t13 = $[94];
	let t14;
	if ($[95] !== t10 || $[96] !== t11 || $[97] !== t13) {
		t14 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
			className: t10,
			children: [t11, t13]
		});
		$[95] = t10;
		$[96] = t11;
		$[97] = t13;
		$[98] = t14;
	} else t14 = $[98];
	return t14;
}
function _temp$8(value) {
	return !value;
}
// src/client/pages/trigger/detail/page.tsx
function TriggerDetail() {
	const $ = (0, react_compiler_runtime.c)(162);
	const { t } = useTranslation();
	const { go, openTicket } = useActions();
	const id = useStore(_temp$7);
	let t0;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = {
			queryKey: keys.project,
			queryFn: _temp2$4
		};
		$[0] = t0;
	} else t0 = $[0];
	const project = (0, _tanstack_react_query.useQuery)(t0);
	let t1;
	if ($[1] === Symbol.for("react.memo_cache_sentinel")) {
		t1 = {
			queryKey: keys.trigger,
			queryFn: _temp3$2,
			refetchInterval: 3e4,
			staleTime: 0,
			gcTime: 0,
			refetchOnMount: "always"
		};
		$[1] = t1;
	} else t1 = $[1];
	const trigger = (0, _tanstack_react_query.useQuery)(t1);
	let t2;
	if ($[2] === Symbol.for("react.memo_cache_sentinel")) {
		t2 = {
			queryKey: keys.thread,
			queryFn: _temp4$1,
			staleTime: 0,
			gcTime: 0,
			refetchOnMount: "always"
		};
		$[2] = t2;
	} else t2 = $[2];
	const thread = (0, _tanstack_react_query.useQuery)(t2);
	let t3;
	if ($[3] === Symbol.for("react.memo_cache_sentinel")) {
		t3 = {
			queryKey: keys.subscription,
			queryFn: _temp5,
			staleTime: 0,
			gcTime: 0,
			refetchOnMount: "always"
		};
		$[3] = t3;
	} else t3 = $[3];
	const subscription = (0, _tanstack_react_query.useQuery)(t3);
	let t4;
	if ($[4] === Symbol.for("react.memo_cache_sentinel")) {
		t4 = {
			queryKey: keys.delivery,
			queryFn: _temp6,
			staleTime: 0,
			gcTime: 0,
			refetchOnMount: "always"
		};
		$[4] = t4;
	} else t4 = $[4];
	const delivery = (0, _tanstack_react_query.useQuery)(t4);
	const error = project.error ?? trigger.error ?? thread.error ?? subscription.error ?? delivery.error;
	const loading = project.isLoading || trigger.isLoading || thread.isLoading || subscription.isLoading || delivery.isLoading;
	let href;
	let latest;
	let t10;
	let t11;
	let t12;
	let t13;
	let t14;
	let t5;
	let t6;
	let t7;
	let t8;
	let t9;
	let tickets;
	if ($[5] !== delivery.data || $[6] !== error || $[7] !== go || $[8] !== id || $[9] !== loading || $[10] !== project.data || $[11] !== subscription.data || $[12] !== t || $[13] !== thread.data || $[14] !== trigger.data) {
		t14 = Symbol.for("react.early_return_sentinel");
		bb0: {
			let t15;
			if ($[28] !== id) {
				t15 = (topic) => topic.latest.thread.id === id;
				$[28] = id;
				$[29] = t15;
			} else t15 = $[29];
			const topic_0 = groupTopics(recordsOf({
				project: project.data,
				trigger: trigger.data,
				thread: thread.data,
				subscription: subscription.data,
				delivery: delivery.data
			})).find(t15);
			let t16;
			if ($[30] === Symbol.for("react.memo_cache_sentinel")) {
				t16 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ArrowLeftIcon, {
					width: 16,
					height: 16
				});
				$[30] = t16;
			} else t16 = $[30];
			let t17;
			if ($[31] !== go) {
				t17 = () => go("trigger");
				$[31] = go;
				$[32] = t17;
			} else t17 = $[32];
			let t18;
			if ($[33] !== t) {
				t18 = t("triggerBack");
				$[33] = t;
				$[34] = t18;
			} else t18 = $[34];
			let t19;
			if ($[35] !== t17 || $[36] !== t18) {
				t19 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
					size: "sm",
					variant: "ghost",
					icon: t16,
					onClick: t17,
					children: t18
				});
				$[35] = t17;
				$[36] = t18;
				$[37] = t19;
			} else t19 = $[37];
			const back = t19;
			if (error) {
				let t20;
				if ($[38] !== back) {
					t20 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: back });
					$[38] = back;
					$[39] = t20;
				} else t20 = $[39];
				const t21 = error.message || "话题详情加载失败，请重试。";
				let t22;
				if ($[40] !== t21) {
					t22 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						role: "alert",
						className: "m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)",
						children: t21
					});
					$[40] = t21;
					$[41] = t22;
				} else t22 = $[41];
				let t23;
				if ($[42] !== t20 || $[43] !== t22) {
					t23 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
						className: "flex flex-col gap-5 pb-10",
						children: [t20, t22]
					});
					$[42] = t20;
					$[43] = t22;
					$[44] = t23;
				} else t23 = $[44];
				t14 = t23;
				break bb0;
			}
			if (loading) {
				let t20;
				if ($[45] !== back) {
					t20 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: back });
					$[45] = back;
					$[46] = t20;
				} else t20 = $[46];
				let t21;
				if ($[47] === Symbol.for("react.memo_cache_sentinel")) {
					t21 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						role: "status",
						className: "m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)",
						children: "正在载入话题详情…"
					});
					$[47] = t21;
				} else t21 = $[47];
				let t22;
				if ($[48] !== t20) {
					t22 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
						className: "flex flex-col gap-5 pb-10",
						children: [t20, t21]
					});
					$[48] = t20;
					$[49] = t22;
				} else t22 = $[49];
				t14 = t22;
				break bb0;
			}
			if (!topic_0) {
				let t20;
				if ($[50] !== back) {
					t20 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: back });
					$[50] = back;
					$[51] = t20;
				} else t20 = $[51];
				let t21;
				if ($[52] !== t) {
					t21 = t("triggerTopicNotFound");
					$[52] = t;
					$[53] = t21;
				} else t21 = $[53];
				let t22;
				if ($[54] !== t21) {
					t22 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Empty, {
						compact: true,
						className: "rounded-xl border border-(--dsw-alias-border-l3) p-5 [&>p]:text-sm [&>p]:text-(--dsw-alias-label-primary)",
						title: t21
					});
					$[54] = t21;
					$[55] = t22;
				} else t22 = $[55];
				let t23;
				if ($[56] !== t20 || $[57] !== t22) {
					t23 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
						className: "flex flex-col gap-5 pb-10",
						children: [t20, t22]
					});
					$[56] = t20;
					$[57] = t22;
					$[58] = t23;
				} else t23 = $[58];
				t14 = t23;
				break bb0;
			}
			const { latest: t20, events } = topic_0;
			latest = t20;
			href = sourceHref(latest.channel, latest.thread.url);
			const channel = latest.channel === "feishu" ? t("triggerFeishu") : latest.channel === "github" ? "GitHub" : "GitLab";
			tickets = [...new Set(events.flatMap(_temp7))];
			t10 = "@container flex min-w-0 flex-col gap-5 pb-10";
			if ($[59] !== t) {
				t11 = t("triggerTopicDetail");
				$[59] = t;
				$[60] = t11;
			} else t11 = $[60];
			if ($[61] !== back) {
				t12 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: back });
				$[61] = back;
				$[62] = t12;
			} else t12 = $[62];
			let t21;
			if ($[63] !== channel) {
				t21 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: channel });
				$[63] = channel;
				$[64] = t21;
			} else t21 = $[64];
			const t22 = href ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("a", {
				href,
				target: "_blank",
				rel: "noopener noreferrer",
				title: t("triggerSampleLink"),
				className: "text-(--dsw-alias-state-business-primary) underline-offset-4 hover:underline focus-visible:underline",
				children: [
					latest.thread.ref,
					" ",
					"↗"
				]
			}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: latest.thread.ref });
			const t23 = THREAD_KINDS[latest.thread.kind];
			let t24;
			if ($[65] !== t || $[66] !== t23) {
				t24 = t(t23);
				$[65] = t;
				$[66] = t23;
				$[67] = t24;
			} else t24 = $[67];
			let t25;
			if ($[68] !== t24) {
				t25 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
					tone: "neutral",
					children: t24
				});
				$[68] = t24;
				$[69] = t25;
			} else t25 = $[69];
			const t26 = TRIAGE[latest.thread.triage];
			let t27;
			if ($[70] !== t || $[71] !== t26) {
				t27 = t(t26);
				$[70] = t;
				$[71] = t26;
				$[72] = t27;
			} else t27 = $[72];
			let t28;
			if ($[73] !== t27) {
				t28 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
					tone: "outline",
					children: t27
				});
				$[73] = t27;
				$[74] = t28;
			} else t28 = $[74];
			let t29;
			if ($[75] !== t21 || $[76] !== t22 || $[77] !== t25 || $[78] !== t28) {
				t29 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "mb-2 flex flex-wrap items-center gap-2 text-xs text-(--dsw-alias-label-tertiary)",
					children: [
						t21,
						t22,
						t25,
						t28
					]
				});
				$[75] = t21;
				$[76] = t22;
				$[77] = t25;
				$[78] = t28;
				$[79] = t29;
			} else t29 = $[79];
			t13 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", { children: [t29, /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
				className: "m-0 text-lg leading-7 font-medium [overflow-wrap:anywhere]",
				children: latest.thread.title
			})] });
			t9 = "grid min-w-0 gap-5 @min-[780px]:grid-cols-[minmax(0,1fr)_250px]";
			t7 = "min-w-0";
			let t30;
			if ($[80] !== t) {
				t30 = t("triggerTimeline");
				$[80] = t;
				$[81] = t30;
			} else t30 = $[81];
			let t31;
			if ($[82] !== t30) {
				t31 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
					className: "m-0 text-sm font-medium",
					children: t30
				});
				$[82] = t30;
				$[83] = t31;
			} else t31 = $[83];
			const t32 = t("triggerEventCount", { count: events.length });
			let t33;
			if ($[84] !== t) {
				t33 = t("triggerNewestFirst");
				$[84] = t;
				$[85] = t33;
			} else t33 = $[85];
			t8 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "mb-4 flex items-center justify-between gap-2",
				children: [t31, /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					className: "text-xs text-(--dsw-alias-label-tertiary)",
					children: [
						t32,
						" ",
						"·",
						" ",
						t33
					]
				})]
			});
			t5 = "m-0 list-none p-0 pl-1.5";
			t6 = events.map(_temp8);
		}
		$[5] = delivery.data;
		$[6] = error;
		$[7] = go;
		$[8] = id;
		$[9] = loading;
		$[10] = project.data;
		$[11] = subscription.data;
		$[12] = t;
		$[13] = thread.data;
		$[14] = trigger.data;
		$[15] = href;
		$[16] = latest;
		$[17] = t10;
		$[18] = t11;
		$[19] = t12;
		$[20] = t13;
		$[21] = t14;
		$[22] = t5;
		$[23] = t6;
		$[24] = t7;
		$[25] = t8;
		$[26] = t9;
		$[27] = tickets;
	} else {
		href = $[15];
		latest = $[16];
		t10 = $[17];
		t11 = $[18];
		t12 = $[19];
		t13 = $[20];
		t14 = $[21];
		t5 = $[22];
		t6 = $[23];
		t7 = $[24];
		t8 = $[25];
		t9 = $[26];
		tickets = $[27];
	}
	if (t14 !== Symbol.for("react.early_return_sentinel")) return t14;
	let t15;
	if ($[86] !== t5 || $[87] !== t6) {
		t15 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ol", {
			className: t5,
			children: t6
		});
		$[86] = t5;
		$[87] = t6;
		$[88] = t15;
	} else t15 = $[88];
	let t16;
	if ($[89] !== t15 || $[90] !== t7 || $[91] !== t8) {
		t16 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: t7,
			children: [t8, t15]
		});
		$[89] = t15;
		$[90] = t7;
		$[91] = t8;
		$[92] = t16;
	} else t16 = $[92];
	let t17;
	if ($[93] !== t) {
		t17 = t("triggerThread");
		$[93] = t;
		$[94] = t17;
	} else t17 = $[94];
	let t18;
	if ($[95] !== t17) {
		t18 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
			className: "m-0 text-sm font-medium",
			children: t17
		});
		$[95] = t17;
		$[96] = t18;
	} else t18 = $[96];
	let t19;
	if ($[97] !== t) {
		t19 = t("ticketProject");
		$[97] = t;
		$[98] = t19;
	} else t19 = $[98];
	let t20;
	if ($[99] !== t19) {
		t20 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("dt", {
			className: "text-(--dsw-alias-label-tertiary)",
			children: t19
		});
		$[99] = t19;
		$[100] = t20;
	} else t20 = $[100];
	let t21;
	if ($[101] !== latest.thread.project || $[102] !== t) {
		t21 = latest.thread.project ?? t("triggerNoProject");
		$[101] = latest.thread.project;
		$[102] = t;
		$[103] = t21;
	} else t21 = $[103];
	let t22;
	if ($[104] !== t21) {
		t22 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("dd", {
			className: "m-0 mt-1 break-all leading-5",
			children: t21
		});
		$[104] = t21;
		$[105] = t22;
	} else t22 = $[105];
	let t23;
	if ($[106] !== t20 || $[107] !== t22) {
		t23 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [t20, t22] });
		$[106] = t20;
		$[107] = t22;
		$[108] = t23;
	} else t23 = $[108];
	let t24;
	if ($[109] !== t) {
		t24 = t("triggerThreadId");
		$[109] = t;
		$[110] = t24;
	} else t24 = $[110];
	let t25;
	if ($[111] !== t24) {
		t25 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("dt", {
			className: "text-(--dsw-alias-label-tertiary)",
			children: t24
		});
		$[111] = t24;
		$[112] = t25;
	} else t25 = $[112];
	let t26;
	if ($[113] !== latest.thread.id) {
		t26 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("dd", {
			className: "m-0 mt-1 break-all font-mono text-[11px] leading-5",
			children: latest.thread.id
		});
		$[113] = latest.thread.id;
		$[114] = t26;
	} else t26 = $[114];
	let t27;
	if ($[115] !== t25 || $[116] !== t26) {
		t27 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [t25, t26] });
		$[115] = t25;
		$[116] = t26;
		$[117] = t27;
	} else t27 = $[117];
	let t28;
	if ($[118] !== t23 || $[119] !== t27) {
		t28 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("dl", {
			className: "m-0 mt-3 flex flex-col gap-3 text-xs",
			children: [t23, t27]
		});
		$[118] = t23;
		$[119] = t27;
		$[120] = t28;
	} else t28 = $[120];
	let t29;
	if ($[121] !== t18 || $[122] !== t28) {
		t29 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
			className: "rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-4",
			children: [t18, t28]
		});
		$[121] = t18;
		$[122] = t28;
		$[123] = t29;
	} else t29 = $[123];
	let t30;
	if ($[124] !== t) {
		t30 = t("triggerLinkedTasks");
		$[124] = t;
		$[125] = t30;
	} else t30 = $[125];
	let t31;
	if ($[126] !== t30) {
		t31 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
			className: "m-0 text-sm font-medium",
			children: t30
		});
		$[126] = t30;
		$[127] = t31;
	} else t31 = $[127];
	let t32;
	if ($[128] !== openTicket || $[129] !== t || $[130] !== tickets) {
		t32 = tickets.length ? tickets.map((ticket) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
			size: "sm",
			variant: "outline",
			onClick: () => openTicket(ticket),
			children: ticket
		}, ticket)) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Empty, {
			compact: true,
			className: "[&>p]:text-xs [&>p]:text-(--dsw-alias-label-tertiary)",
			title: t("triggerNoTask")
		});
		$[128] = openTicket;
		$[129] = t;
		$[130] = tickets;
		$[131] = t32;
	} else t32 = $[131];
	let t33;
	if ($[132] !== t32) {
		t33 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "mt-3 flex flex-wrap gap-2",
			children: t32
		});
		$[132] = t32;
		$[133] = t33;
	} else t33 = $[133];
	let t34;
	if ($[134] !== t31 || $[135] !== t33) {
		t34 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
			className: "rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-4",
			children: [t31, t33]
		});
		$[134] = t31;
		$[135] = t33;
		$[136] = t34;
	} else t34 = $[136];
	let t35;
	if ($[137] !== latest.thread.id) {
		t35 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(AnswerBox, { threadId: latest.thread.id });
		$[137] = latest.thread.id;
		$[138] = t35;
	} else t35 = $[138];
	let t36;
	if ($[139] !== t) {
		t36 = t("triggerExternalText");
		$[139] = t;
		$[140] = t36;
	} else t36 = $[140];
	let t37;
	if ($[141] !== t36) {
		t37 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "m-0 text-[11px] leading-5 text-(--dsw-alias-label-tertiary)",
			children: t36
		});
		$[141] = t36;
		$[142] = t37;
	} else t37 = $[142];
	let t38;
	if ($[143] !== href || $[144] !== t) {
		t38 = href && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "m-0 text-[11px] leading-5 text-(--dsw-alias-label-tertiary)",
			children: t("triggerSampleLink")
		});
		$[143] = href;
		$[144] = t;
		$[145] = t38;
	} else t38 = $[145];
	let t39;
	if ($[146] !== t29 || $[147] !== t34 || $[148] !== t35 || $[149] !== t37 || $[150] !== t38) {
		t39 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("aside", {
			className: "flex min-w-0 flex-col gap-4 self-start @min-[780px]:sticky @min-[780px]:top-4",
			children: [
				t29,
				t34,
				t35,
				t37,
				t38
			]
		});
		$[146] = t29;
		$[147] = t34;
		$[148] = t35;
		$[149] = t37;
		$[150] = t38;
		$[151] = t39;
	} else t39 = $[151];
	let t40;
	if ($[152] !== t16 || $[153] !== t39 || $[154] !== t9) {
		t40 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: t9,
			children: [t16, t39]
		});
		$[152] = t16;
		$[153] = t39;
		$[154] = t9;
		$[155] = t40;
	} else t40 = $[155];
	let t41;
	if ($[156] !== t10 || $[157] !== t11 || $[158] !== t12 || $[159] !== t13 || $[160] !== t40) {
		t41 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
			className: t10,
			"aria-label": t11,
			children: [
				t12,
				t13,
				t40
			]
		});
		$[156] = t10;
		$[157] = t11;
		$[158] = t12;
		$[159] = t13;
		$[160] = t40;
		$[161] = t41;
	} else t41 = $[161];
	return t41;
}
function _temp8(event_0) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Event$1, { event: event_0 }, event_0.id);
}
function _temp7(event) {
	return [...event.tickets];
}
function _temp6() {
	return getApiSupermeshDelivery();
}
function _temp5() {
	return getApiSupermeshSubscription();
}
function _temp4$1() {
	return getApiSupermeshThread();
}
function _temp3$2() {
	return getApiSupermeshTrigger();
}
function _temp2$4() {
	return getApiSupermeshProject();
}
function _temp$7(state) {
	return state.trigger.selectedId;
}
// src/client/pages/trigger/components/filters.tsx
function Filters() {
	const $ = (0, react_compiler_runtime.c)(48);
	const { t } = useTranslation();
	const { filters, openFilter } = useStore(_temp$6);
	const { setTriggerFilters, resetTriggerFilters, setTriggerFilterMenu } = useActions();
	let t0;
	if ($[0] !== filters.channel || $[1] !== filters.kind || $[2] !== filters.mentionedOnly || $[3] !== filters.query || $[4] !== filters.status) {
		t0 = filters.query.trim() || filters.channel !== "all" || filters.status !== "all" || filters.kind !== "all" || filters.mentionedOnly;
		$[0] = filters.channel;
		$[1] = filters.kind;
		$[2] = filters.mentionedOnly;
		$[3] = filters.query;
		$[4] = filters.status;
		$[5] = t0;
	} else t0 = $[5];
	const active = t0;
	let t1;
	let t2;
	let t3;
	let t4;
	if ($[6] !== active || $[7] !== filters || $[8] !== openFilter || $[9] !== resetTriggerFilters || $[10] !== setTriggerFilterMenu || $[11] !== setTriggerFilters || $[12] !== t) {
		const menus = [
			{
				key: "channel",
				label: t("triggerChannelFilter"),
				items: [
					{
						id: "all",
						label: t("triggerAllChannels")
					},
					{
						id: "github",
						label: "GitHub"
					},
					{
						id: "gitlab",
						label: "GitLab"
					},
					{
						id: "feishu",
						label: t("triggerFeishu")
					}
				]
			},
			{
				key: "kind",
				label: t("triggerKindFilter"),
				items: [{
					id: "all",
					label: t("triggerAllKinds")
				}, ...Object.entries(KINDS).map((t5) => {
					const [id, label] = t5;
					return {
						id,
						label: t(label)
					};
				})]
			},
			{
				key: "status",
				label: t("triggerStatusFilter"),
				items: [{
					id: "all",
					label: t("triggerAllStatuses")
				}, ...Object.entries(STATUSES).map((t6) => {
					const [id_0, status] = t6;
					return {
						id: id_0,
						label: t(status.label)
					};
				})]
			}
		];
		t1 = "flex flex-wrap items-center gap-2";
		const t7 = filters.query;
		let t8;
		if ($[17] !== setTriggerFilters) {
			t8 = (event) => setTriggerFilters({ query: event.currentTarget.value });
			$[17] = setTriggerFilters;
			$[18] = t8;
		} else t8 = $[18];
		let t9;
		if ($[19] !== t) {
			t9 = t("triggerSearch");
			$[19] = t;
			$[20] = t9;
		} else t9 = $[20];
		let t10;
		if ($[21] !== t) {
			t10 = t("triggerSearch");
			$[21] = t;
			$[22] = t10;
		} else t10 = $[22];
		if ($[23] !== filters.query || $[24] !== t10 || $[25] !== t8 || $[26] !== t9) {
			t2 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
				type: "search",
				value: t7,
				onChange: t8,
				placeholder: t9,
				"aria-label": t10,
				className: "min-w-48 flex-1 !text-xs"
			});
			$[23] = filters.query;
			$[24] = t10;
			$[25] = t8;
			$[26] = t9;
			$[27] = t2;
		} else t2 = $[27];
		if ($[28] !== active || $[29] !== resetTriggerFilters || $[30] !== t) {
			t3 = active && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
				size: "sm",
				variant: "ghost",
				onClick: resetTriggerFilters,
				children: t("triggerReset")
			});
			$[28] = active;
			$[29] = resetTriggerFilters;
			$[30] = t;
			$[31] = t3;
		} else t3 = $[31];
		t4 = menus.map((menu) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Menu, {
			open: openFilter === menu.key,
			items: menu.items,
			selectedId: filters[menu.key],
			onClose: () => setTriggerFilterMenu(null),
			onSelect: (value) => setTriggerFilters({ [menu.key]: value }),
			portal: true,
			minWidthFromAnchor: true,
			dense: true,
			anchor: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(_deepseek_ai_dsh_client_ui_primitives.Button, {
				size: "sm",
				variant: "outline",
				"aria-label": `${menu.label}: ${menu.items.find((item) => item.id === filters[menu.key])?.label}`,
				"aria-haspopup": "menu",
				"aria-expanded": openFilter === menu.key,
				onClick: () => setTriggerFilterMenu(openFilter === menu.key ? null : menu.key),
				children: [menu.items.find((item_0) => item_0.id === filters[menu.key])?.label, /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconChevronDownOutlineRegular, { size: 14 })]
			})
		}, menu.key));
		$[6] = active;
		$[7] = filters;
		$[8] = openFilter;
		$[9] = resetTriggerFilters;
		$[10] = setTriggerFilterMenu;
		$[11] = setTriggerFilters;
		$[12] = t;
		$[13] = t1;
		$[14] = t2;
		$[15] = t3;
		$[16] = t4;
	} else {
		t1 = $[13];
		t2 = $[14];
		t3 = $[15];
		t4 = $[16];
	}
	let t5;
	if ($[32] !== setTriggerFilters) {
		t5 = (event_0) => setTriggerFilters({ mentionedOnly: event_0.currentTarget.checked });
		$[32] = setTriggerFilters;
		$[33] = t5;
	} else t5 = $[33];
	let t6;
	if ($[34] !== filters.mentionedOnly || $[35] !== t5) {
		t6 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
			type: "checkbox",
			checked: filters.mentionedOnly,
			onChange: t5,
			className: "accent-(--dsw-alias-state-business-primary)"
		});
		$[34] = filters.mentionedOnly;
		$[35] = t5;
		$[36] = t6;
	} else t6 = $[36];
	let t7;
	if ($[37] !== t) {
		t7 = t("triggerMentionedOnly");
		$[37] = t;
		$[38] = t7;
	} else t7 = $[38];
	let t8;
	if ($[39] !== t6 || $[40] !== t7) {
		t8 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
			className: "flex h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap text-xs text-(--dsw-alias-label-secondary)",
			children: [t6, t7]
		});
		$[39] = t6;
		$[40] = t7;
		$[41] = t8;
	} else t8 = $[41];
	let t9;
	if ($[42] !== t1 || $[43] !== t2 || $[44] !== t3 || $[45] !== t4 || $[46] !== t8) {
		t9 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: t1,
			children: [
				t2,
				t3,
				t4,
				t8
			]
		});
		$[42] = t1;
		$[43] = t2;
		$[44] = t3;
		$[45] = t4;
		$[46] = t8;
		$[47] = t9;
	} else t9 = $[47];
	return t9;
}
function _temp$6(state) {
	return state.trigger;
}
// src/client/pages/trigger/components/row.tsx
function Row(t0) {
	const $ = (0, react_compiler_runtime.c)(83);
	const { topic } = t0;
	const { t } = useTranslation();
	const { openThread } = useActions();
	const record = topic.latest;
	const Icon = record.channel === "github" ? GitHubIcon : record.channel === "feishu" ? FeishuIcon : GitLabIcon;
	const status = STATUSES[deliveryStatus({
		...record,
		deliveries: topic.events.flatMap(_temp$5)
	})];
	let t1;
	if ($[0] !== record.channel || $[1] !== t) {
		t1 = record.channel === "feishu" ? t("triggerFeishu") : record.channel === "github" ? "GitHub" : "GitLab";
		$[0] = record.channel;
		$[1] = t;
		$[2] = t1;
	} else t1 = $[2];
	const channel = t1;
	let t2;
	if ($[3] !== openThread || $[4] !== record.thread.id) {
		t2 = () => openThread(record.thread.id);
		$[3] = openThread;
		$[4] = record.thread.id;
		$[5] = t2;
	} else t2 = $[5];
	let t3;
	if ($[6] !== t) {
		t3 = t("triggerOpenTopic");
		$[6] = t;
		$[7] = t3;
	} else t3 = $[7];
	const t4 = `${t3} ${record.thread.title}`;
	let t5;
	if ($[8] !== Icon) {
		t5 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Icon, {
			width: 18,
			height: 18
		});
		$[8] = Icon;
		$[9] = t5;
	} else t5 = $[9];
	let t6;
	if ($[10] !== channel || $[11] !== t5) {
		t6 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-(--dsw-alias-card-fill)",
			title: channel,
			children: t5
		});
		$[10] = channel;
		$[11] = t5;
		$[12] = t6;
	} else t6 = $[12];
	let t7;
	if ($[13] !== record.thread.title) {
		t7 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "min-w-0 font-medium text-(--dsw-alias-label-primary) underline-offset-4 group-hover/topic:underline",
			children: record.thread.title
		});
		$[13] = record.thread.title;
		$[14] = t7;
	} else t7 = $[14];
	let t8;
	if ($[15] !== record.thread.ref) {
		t8 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "text-xs text-(--dsw-alias-label-tertiary)",
			children: record.thread.ref
		});
		$[15] = record.thread.ref;
		$[16] = t8;
	} else t8 = $[16];
	const t9 = KINDS[record.kind];
	let t10;
	if ($[17] !== t || $[18] !== t9) {
		t10 = t(t9);
		$[17] = t;
		$[18] = t9;
		$[19] = t10;
	} else t10 = $[19];
	let t11;
	if ($[20] !== t10) {
		t11 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
			tone: "neutral",
			children: t10
		});
		$[20] = t10;
		$[21] = t11;
	} else t11 = $[21];
	let t12;
	if ($[22] !== record.mentioned || $[23] !== t) {
		t12 = record.mentioned && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
			tone: "info",
			children: t("triggerMentioned")
		});
		$[22] = record.mentioned;
		$[23] = t;
		$[24] = t12;
	} else t12 = $[24];
	let t13;
	if ($[25] !== t11 || $[26] !== t12 || $[27] !== t7 || $[28] !== t8) {
		t13 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
			className: "flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] leading-5",
			children: [
				t7,
				t8,
				t11,
				t12
			]
		});
		$[25] = t11;
		$[26] = t12;
		$[27] = t7;
		$[28] = t8;
		$[29] = t13;
	} else t13 = $[29];
	let t14;
	if ($[30] !== record.text) {
		t14 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "mt-1 block truncate text-xs leading-5 text-(--dsw-alias-label-secondary)",
			children: record.text
		});
		$[30] = record.text;
		$[31] = t14;
	} else t14 = $[31];
	let t15;
	if ($[32] !== channel) {
		t15 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: channel });
		$[32] = channel;
		$[33] = t15;
	} else t15 = $[33];
	let t16;
	if ($[34] === Symbol.for("react.memo_cache_sentinel")) {
		t16 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			"aria-hidden": "true",
			children: "·"
		});
		$[34] = t16;
	} else t16 = $[34];
	let t17;
	if ($[35] !== record.actor) {
		t17 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: record.actor });
		$[35] = record.actor;
		$[36] = t17;
	} else t17 = $[36];
	let t18;
	if ($[37] !== record.human || $[38] !== t) {
		t18 = !record.human && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("triggerAutomated") });
		$[37] = record.human;
		$[38] = t;
		$[39] = t18;
	} else t18 = $[39];
	let t19;
	if ($[40] === Symbol.for("react.memo_cache_sentinel")) {
		t19 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			"aria-hidden": "true",
			children: "·"
		});
		$[40] = t19;
	} else t19 = $[40];
	let t20;
	if ($[41] !== t || $[42] !== topic.events.length) {
		t20 = t("triggerEventCount", { count: topic.events.length });
		$[41] = t;
		$[42] = topic.events.length;
		$[43] = t20;
	} else t20 = $[43];
	let t21;
	if ($[44] !== t20) {
		t21 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t20 });
		$[44] = t20;
		$[45] = t21;
	} else t21 = $[45];
	let t22;
	if ($[46] !== record.thread.project) {
		t22 = record.thread.project && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			"aria-hidden": "true",
			children: "·"
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "[overflow-wrap:anywhere]",
			children: record.thread.project
		})] });
		$[46] = record.thread.project;
		$[47] = t22;
	} else t22 = $[47];
	let t23;
	if ($[48] !== t15 || $[49] !== t17 || $[50] !== t18 || $[51] !== t21 || $[52] !== t22) {
		t23 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
			className: "mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] leading-4 text-(--dsw-alias-label-tertiary)",
			children: [
				t15,
				t16,
				t17,
				t18,
				t19,
				t21,
				t22
			]
		});
		$[48] = t15;
		$[49] = t17;
		$[50] = t18;
		$[51] = t21;
		$[52] = t22;
		$[53] = t23;
	} else t23 = $[53];
	let t24;
	if ($[54] !== t13 || $[55] !== t14 || $[56] !== t23) {
		t24 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
			className: "min-w-0 flex-1",
			children: [
				t13,
				t14,
				t23
			]
		});
		$[54] = t13;
		$[55] = t14;
		$[56] = t23;
		$[57] = t24;
	} else t24 = $[57];
	const t25 = status.tone;
	let t26;
	if ($[58] !== status.label || $[59] !== t) {
		t26 = t(status.label);
		$[58] = status.label;
		$[59] = t;
		$[60] = t26;
	} else t26 = $[60];
	let t27;
	if ($[61] !== status.tone || $[62] !== t26) {
		t27 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
			tone: t25,
			children: t26
		});
		$[61] = status.tone;
		$[62] = t26;
		$[63] = t27;
	} else t27 = $[63];
	const t28 = record.at;
	const t29 = record.at;
	let t30;
	if ($[64] !== record.at) {
		t30 = record.at.slice(11, 16);
		$[64] = record.at;
		$[65] = t30;
	} else t30 = $[65];
	let t31;
	if ($[66] !== record.at || $[67] !== t30) {
		t31 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("time", {
			dateTime: t28,
			title: t29,
			className: "text-[11px] text-(--dsw-alias-label-tertiary) tabular-nums",
			children: t30
		});
		$[66] = record.at;
		$[67] = t30;
		$[68] = t31;
	} else t31 = $[68];
	let t32;
	if ($[69] !== t) {
		t32 = t("triggerOpenTopic");
		$[69] = t;
		$[70] = t32;
	} else t32 = $[70];
	let t33;
	if ($[71] !== t32) {
		t33 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "text-[11px] text-(--dsw-alias-label-tertiary)",
			children: t32
		});
		$[71] = t32;
		$[72] = t33;
	} else t33 = $[72];
	let t34;
	if ($[73] !== t27 || $[74] !== t31 || $[75] !== t33) {
		t34 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
			className: "flex shrink-0 flex-col items-end gap-2",
			children: [
				t27,
				t31,
				t33
			]
		});
		$[73] = t27;
		$[74] = t31;
		$[75] = t33;
		$[76] = t34;
	} else t34 = $[76];
	let t35;
	if ($[77] !== t2 || $[78] !== t24 || $[79] !== t34 || $[80] !== t4 || $[81] !== t6) {
		t35 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("li", {
			className: "border-t border-(--dsw-alias-border-l3) first:border-t-0",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
				type: "button",
				onClick: t2,
				"aria-label": t4,
				className: "group/topic flex w-full cursor-pointer items-start gap-3 rounded-xl border-0 bg-transparent p-4 text-left font-[inherit] outline-none transition-colors hover:bg-(--dsw-alias-card-fill) focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--dsw-alias-state-business-primary)",
				children: [
					t6,
					t24,
					t34
				]
			})
		});
		$[77] = t2;
		$[78] = t24;
		$[79] = t34;
		$[80] = t4;
		$[81] = t6;
		$[82] = t35;
	} else t35 = $[82];
	return t35;
}
function _temp$5(event) {
	return [...event.deliveries];
}
// src/client/pages/trigger/components/summary.tsx
function Summary(t0) {
	const $ = (0, react_compiler_runtime.c)(29);
	const { filters } = t0;
	const { t } = useTranslation();
	const { setTriggerFilters } = useActions();
	const selected = useStore(_temp$4);
	let t1;
	let t2;
	let t3;
	if ($[0] !== filters) {
		const params = Object.fromEntries(Object.entries(filters).filter(_temp2$3));
		t2 = _tanstack_react_query.useQuery;
		t1 = keys.topicCount(params);
		t3 = () => getApiSupermeshTopicCount(params);
		$[0] = filters;
		$[1] = t1;
		$[2] = t2;
		$[3] = t3;
	} else {
		t1 = $[1];
		t2 = $[2];
		t3 = $[3];
	}
	let t4;
	if ($[4] !== t1 || $[5] !== t3) {
		t4 = {
			queryKey: t1,
			queryFn: t3,
			refetchInterval: 3e4,
			placeholderData: _tanstack_react_query.keepPreviousData
		};
		$[4] = t1;
		$[5] = t3;
		$[6] = t4;
	} else t4 = $[6];
	const data = t2(t4).data;
	let t5;
	if ($[7] !== t) {
		t5 = t("triggerReceived");
		$[7] = t;
		$[8] = t5;
	} else t5 = $[8];
	const t6 = data?.all ?? 0;
	let t7;
	if ($[9] !== t5 || $[10] !== t6) {
		t7 = {
			value: "all",
			label: t5,
			count: t6,
			color: "var(--dsw-alias-label-primary)"
		};
		$[9] = t5;
		$[10] = t6;
		$[11] = t7;
	} else t7 = $[11];
	let t8;
	if ($[12] === Symbol.for("react.memo_cache_sentinel")) {
		t8 = [
			"pending",
			"done",
			"stalled"
		];
		$[12] = t8;
	} else t8 = $[12];
	let t9;
	if ($[13] !== data || $[14] !== t) {
		t9 = t8.map((value_0) => ({
			value: value_0,
			label: t(STATUSES[value_0].label),
			count: data?.[value_0] ?? 0,
			color: `var(--dsw-alias-state-${value_0 === "stalled" ? "error" : value_0 === "done" ? "success" : "business"}-primary)`
		}));
		$[13] = data;
		$[14] = t;
		$[15] = t9;
	} else t9 = $[15];
	let t10;
	if ($[16] !== t7 || $[17] !== t9) {
		t10 = [t7, ...t9];
		$[16] = t7;
		$[17] = t9;
		$[18] = t10;
	} else t10 = $[18];
	const cards = t10;
	let t11;
	if ($[19] !== t) {
		t11 = t("triggerSummary");
		$[19] = t;
		$[20] = t11;
	} else t11 = $[20];
	let t12;
	if ($[21] !== cards || $[22] !== selected || $[23] !== setTriggerFilters || $[24] !== t) {
		t12 = cards.map((card) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
			type: "button",
			"aria-pressed": selected === card.value,
			onClick: () => setTriggerFilters({ status: card.value }),
			className: `flex min-w-0 cursor-pointer flex-col gap-2 rounded-2xl border bg-(--dsw-alias-bg-layer-1) px-4 py-3.5 text-left outline-none transition-colors hover:bg-(--dsw-alias-card-fill) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--dsw-alias-state-business-primary) ${selected === card.value ? "border-(--dsw-alias-state-business-primary)" : "border-(--dsw-alias-border-l3)"}`,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				className: "flex items-center gap-2 text-xs leading-5 text-(--dsw-alias-label-secondary)",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "size-1.5 rounded-full",
					style: { background: card.color }
				}), card.label]
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				className: "text-[26px] leading-8 font-semibold tracking-tight tabular-nums",
				children: [card.count, /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "ml-2 text-xs font-normal text-(--dsw-alias-label-tertiary)",
					children: t("triggerTopicsUnit")
				})]
			})]
		}, card.value));
		$[21] = cards;
		$[22] = selected;
		$[23] = setTriggerFilters;
		$[24] = t;
		$[25] = t12;
	} else t12 = $[25];
	let t13;
	if ($[26] !== t11 || $[27] !== t12) {
		t13 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "grid grid-cols-2 gap-3 @min-[740px]:grid-cols-4",
			role: "group",
			"aria-label": t11,
			children: t12
		});
		$[26] = t11;
		$[27] = t12;
		$[28] = t13;
	} else t13 = $[28];
	return t13;
}
function _temp2$3(t0) {
	const [, value] = t0;
	return value !== void 0 && value !== "";
}
function _temp$4(state) {
	return state.trigger.filters.status;
}
function Trigger() {
	const $ = (0, react_compiler_runtime.c)(112);
	const { t } = useTranslation();
	const filters = useStore(_temp$3);
	const { resetTriggerFilters } = useActions();
	let t0;
	if ($[0] !== filters.query) {
		t0 = filters.query.trim();
		$[0] = filters.query;
		$[1] = t0;
	} else t0 = $[1];
	const debouncedQuery = useDebouncedValue(t0);
	const [page, setPage] = (0, react.useState)(1);
	let t1;
	if ($[2] === Symbol.for("react.memo_cache_sentinel")) {
		t1 = () => {
			setPage(1);
		};
		$[2] = t1;
	} else t1 = $[2];
	let t2;
	if ($[3] !== debouncedQuery || $[4] !== filters.channel || $[5] !== filters.kind || $[6] !== filters.mentionedOnly || $[7] !== filters.status) {
		t2 = [
			debouncedQuery,
			filters.channel,
			filters.status,
			filters.kind,
			filters.mentionedOnly
		];
		$[3] = debouncedQuery;
		$[4] = filters.channel;
		$[5] = filters.kind;
		$[6] = filters.mentionedOnly;
		$[7] = filters.status;
		$[8] = t2;
	} else t2 = $[8];
	(0, react.useEffect)(t1, t2);
	const t3 = debouncedQuery || void 0;
	const t4 = filters.channel === "all" ? void 0 : filters.channel;
	const t5 = filters.kind === "all" ? void 0 : filters.kind;
	const t6 = filters.mentionedOnly ? "true" : void 0;
	let countFilters;
	let params;
	let t7;
	let t8;
	if ($[9] !== filters.status || $[10] !== page || $[11] !== t3 || $[12] !== t4 || $[13] !== t5 || $[14] !== t6) {
		countFilters = {
			query: t3,
			channel: t4,
			kind: t5,
			mentionedOnly: t6
		};
		const query = {
			...countFilters,
			status: filters.status === "all" ? void 0 : filters.status
		};
		params = Object.fromEntries(Object.entries(query).filter(_temp2$2));
		t8 = _tanstack_react_query.useQuery;
		t7 = keys.topicPage(page, 5, query);
		$[9] = filters.status;
		$[10] = page;
		$[11] = t3;
		$[12] = t4;
		$[13] = t5;
		$[14] = t6;
		$[15] = countFilters;
		$[16] = params;
		$[17] = t7;
		$[18] = t8;
	} else {
		countFilters = $[15];
		params = $[16];
		t7 = $[17];
		t8 = $[18];
	}
	let t9;
	if ($[19] !== page || $[20] !== params) {
		t9 = () => getApiSupermeshTopic({
			...params,
			page: String(page),
			pageSize: String(5)
		});
		$[19] = page;
		$[20] = params;
		$[21] = t9;
	} else t9 = $[21];
	let t10;
	if ($[22] !== t7 || $[23] !== t9) {
		t10 = {
			queryKey: t7,
			queryFn: t9,
			refetchInterval: 3e4,
			placeholderData: _tanstack_react_query.keepPreviousData
		};
		$[22] = t7;
		$[23] = t9;
		$[24] = t10;
	} else t10 = $[24];
	const topic = t8(t10);
	let content;
	let current;
	let error;
	let loading;
	let pageCount;
	let t11;
	let t12;
	let t13;
	let t14;
	let t15;
	let t16;
	let t17;
	let t18;
	let t19;
	let total;
	if ($[25] !== countFilters || $[26] !== page || $[27] !== resetTriggerFilters || $[28] !== t || $[29] !== topic.data?.data || $[30] !== topic.data?.total || $[31] !== topic.error || $[32] !== topic.isLoading) {
		const records = topic.data?.data ?? [];
		total = topic.data?.total ?? 0;
		pageCount = Math.max(1, Math.ceil(total / 5));
		current = Math.min(page, pageCount);
		error = topic.error;
		loading = topic.isLoading;
		if (error) {
			const t20 = error.message || "触发记录加载失败，请重试。";
			let t21;
			if ($[48] !== t20) {
				t21 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					role: "alert",
					className: "m-0 px-4 py-6 text-xs text-(--dsw-alias-state-error-primary)",
					children: t20
				});
				$[48] = t20;
				$[49] = t21;
			} else t21 = $[49];
			content = t21;
		} else if (loading) {
			let t20;
			if ($[50] === Symbol.for("react.memo_cache_sentinel")) {
				t20 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					role: "status",
					className: "m-0 px-4 py-6 text-xs leading-5 text-(--dsw-alias-label-secondary)",
					children: "正在载入触发记录…"
				});
				$[50] = t20;
			} else t20 = $[50];
			content = t20;
		} else if (total) content = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
			className: "m-0 list-none p-0",
			children: records.map(_temp3$1)
		});
		else {
			let t20;
			if ($[51] !== t) {
				t20 = t("triggerEmpty");
				$[51] = t;
				$[52] = t20;
			} else t20 = $[52];
			let t21;
			if ($[53] !== t) {
				t21 = t("triggerEmptyDescription");
				$[53] = t;
				$[54] = t21;
			} else t21 = $[54];
			let t22;
			if ($[55] === Symbol.for("react.memo_cache_sentinel")) {
				t22 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ActivityIcon, {
					width: 24,
					height: 24
				});
				$[55] = t22;
			} else t22 = $[55];
			let t23;
			if ($[56] !== t) {
				t23 = t("triggerReset");
				$[56] = t;
				$[57] = t23;
			} else t23 = $[57];
			let t24;
			if ($[58] !== resetTriggerFilters || $[59] !== t23) {
				t24 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
					size: "sm",
					variant: "outline",
					onClick: resetTriggerFilters,
					children: t23
				});
				$[58] = resetTriggerFilters;
				$[59] = t23;
				$[60] = t24;
			} else t24 = $[60];
			let t25;
			if ($[61] !== t20 || $[62] !== t21 || $[63] !== t24) {
				t25 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Empty, {
					className: "!min-h-0 !gap-3 !py-6",
					title: t20,
					description: t21,
					icon: t22,
					children: t24
				});
				$[61] = t20;
				$[62] = t21;
				$[63] = t24;
				$[64] = t25;
			} else t25 = $[64];
			content = t25;
		}
		t16 = "@container flex min-w-0 flex-col gap-5 pb-10";
		if ($[65] !== t) {
			t17 = t("tabTriggers");
			$[65] = t;
			$[66] = t17;
		} else t17 = $[66];
		let t20;
		if ($[67] !== t) {
			t20 = t("triggerTitle");
			$[67] = t;
			$[68] = t20;
		} else t20 = $[68];
		let t21;
		if ($[69] !== t20) {
			t21 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
				className: "m-0 text-base leading-6 font-medium",
				children: t20
			});
			$[69] = t20;
			$[70] = t21;
		} else t21 = $[70];
		let t22;
		if ($[71] !== t) {
			t22 = t("triggerDescription");
			$[71] = t;
			$[72] = t22;
		} else t22 = $[72];
		let t23;
		if ($[73] !== t22) {
			t23 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: "m-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-secondary)",
				children: t22
			});
			$[73] = t22;
			$[74] = t23;
		} else t23 = $[74];
		if ($[75] !== t21 || $[76] !== t23) {
			t18 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("header", {
				className: "flex flex-wrap items-start justify-between gap-3",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [t21, t23] })
			});
			$[75] = t21;
			$[76] = t23;
			$[77] = t18;
		} else t18 = $[77];
		if ($[78] !== countFilters) {
			t19 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Summary, { filters: countFilters });
			$[78] = countFilters;
			$[79] = t19;
		} else t19 = $[79];
		t14 = "flex flex-col gap-3";
		if ($[80] === Symbol.for("react.memo_cache_sentinel")) {
			t15 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Filters, {});
			$[80] = t15;
		} else t15 = $[80];
		t13 = "flex flex-wrap items-center justify-between gap-2 text-xs text-(--dsw-alias-label-tertiary)";
		t11 = "status";
		t12 = t("triggerResultCount", {
			count: records.length,
			total
		});
		$[25] = countFilters;
		$[26] = page;
		$[27] = resetTriggerFilters;
		$[28] = t;
		$[29] = topic.data?.data;
		$[30] = topic.data?.total;
		$[31] = topic.error;
		$[32] = topic.isLoading;
		$[33] = content;
		$[34] = current;
		$[35] = error;
		$[36] = loading;
		$[37] = pageCount;
		$[38] = t11;
		$[39] = t12;
		$[40] = t13;
		$[41] = t14;
		$[42] = t15;
		$[43] = t16;
		$[44] = t17;
		$[45] = t18;
		$[46] = t19;
		$[47] = total;
	} else {
		content = $[33];
		current = $[34];
		error = $[35];
		loading = $[36];
		pageCount = $[37];
		t11 = $[38];
		t12 = $[39];
		t13 = $[40];
		t14 = $[41];
		t15 = $[42];
		t16 = $[43];
		t17 = $[44];
		t18 = $[45];
		t19 = $[46];
		total = $[47];
	}
	let t20;
	if ($[81] !== t11 || $[82] !== t12) {
		t20 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			role: t11,
			children: t12
		});
		$[81] = t11;
		$[82] = t12;
		$[83] = t20;
	} else t20 = $[83];
	let t21;
	if ($[84] !== t13 || $[85] !== t20) {
		t21 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: t13,
			children: t20
		});
		$[84] = t13;
		$[85] = t20;
		$[86] = t21;
	} else t21 = $[86];
	let t22;
	if ($[87] !== content) {
		t22 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "overflow-hidden rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)",
			children: content
		});
		$[87] = content;
		$[88] = t22;
	} else t22 = $[88];
	let t23;
	if ($[89] !== current || $[90] !== error || $[91] !== loading || $[92] !== pageCount || $[93] !== total) {
		t23 = !error && !loading && total > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Pagination, {
			page: current,
			pageCount,
			onChange: setPage
		});
		$[89] = current;
		$[90] = error;
		$[91] = loading;
		$[92] = pageCount;
		$[93] = total;
		$[94] = t23;
	} else t23 = $[94];
	let t24;
	if ($[95] !== t) {
		t24 = t("triggerPreviewNotice");
		$[95] = t;
		$[96] = t24;
	} else t24 = $[96];
	let t25;
	if ($[97] !== t24) {
		t25 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "m-0 text-[11px] leading-5 text-(--dsw-alias-label-tertiary)",
			children: t24
		});
		$[97] = t24;
		$[98] = t25;
	} else t25 = $[98];
	let t26;
	if ($[99] !== t14 || $[100] !== t15 || $[101] !== t21 || $[102] !== t22 || $[103] !== t23 || $[104] !== t25) {
		t26 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: t14,
			children: [
				t15,
				t21,
				t22,
				t23,
				t25
			]
		});
		$[99] = t14;
		$[100] = t15;
		$[101] = t21;
		$[102] = t22;
		$[103] = t23;
		$[104] = t25;
		$[105] = t26;
	} else t26 = $[105];
	let t27;
	if ($[106] !== t16 || $[107] !== t17 || $[108] !== t18 || $[109] !== t19 || $[110] !== t26) {
		t27 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
			className: t16,
			"aria-label": t17,
			children: [
				t18,
				t19,
				t26
			]
		});
		$[106] = t16;
		$[107] = t17;
		$[108] = t18;
		$[109] = t19;
		$[110] = t26;
		$[111] = t27;
	} else t27 = $[111];
	return t27;
}
function _temp3$1(item) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Row, { topic: item }, item.latest.thread.id);
}
function _temp2$2(t0) {
	const [, value] = t0;
	return value !== void 0;
}
function _temp$3(state) {
	return state.trigger.filters;
}
// src/client/panel.tsx
const TABS = [
	{
		kind: "overview",
		label: "tabOverview"
	},
	{
		kind: "ticket",
		label: "tabTickets"
	},
	{
		kind: "trigger",
		label: "tabTriggers"
	},
	{
		kind: "channel",
		label: "tabChannels"
	},
	{
		kind: "setting",
		label: "tabSettings"
	}
];
function tabOf(page) {
	return page.split("/")[0];
}
function Panel$1() {
	const $ = (0, react_compiler_runtime.c)(77);
	const { t } = useTranslation();
	const ctx = useDshContext();
	let t0;
	if ($[0] !== ctx.layout || $[1] !== ctx.uiWorkspace) {
		t0 = async () => {
			const navigation = ctx.layout.beginNavigation();
			const result = await putApiSupermeshSessionMain();
			if (!result || typeof result.sessionId !== "string" || !result.sessionId.trim()) throw new Error(result && "message" in result && typeof result.message === "string" ? result.message : "打开主会话失败");
			if (!navigation.aborted) ctx.uiWorkspace.openSession(result.sessionId);
		};
		$[0] = ctx.layout;
		$[1] = ctx.uiWorkspace;
		$[2] = t0;
	} else t0 = $[2];
	const [opening, openMain] = useAsyncFn(t0);
	const client = (0, _tanstack_react_query.useQueryClient)();
	let t1;
	if ($[3] !== client) {
		t1 = async () => {
			await client.invalidateQueries();
		};
		$[3] = client;
		$[4] = t1;
	} else t1 = $[4];
	const [refreshing, refresh] = useAsyncFn(t1);
	const selectedTicketId = useStore(_temp$2);
	const page = useStore(_temp2$1);
	const overviewView = useStore(_temp3);
	const graphFullscreen = useStore(_temp4) && page === "overview" && overviewView === "hierarchy";
	const { go: navigate } = useActions();
	const t2 = (0, react.useId)();
	let t3;
	if ($[5] !== t2) {
		t3 = t2.replaceAll(":", "");
		$[5] = t2;
		$[6] = t3;
	} else t3 = $[6];
	const tabsId = t3;
	let t4;
	if ($[7] !== t || $[8] !== tabsId) {
		t4 = TABS.map((tab) => ({
			value: tab.kind,
			label: t(tab.label),
			id: `${tabsId}-${tab.kind}`,
			panelId: `${tabsId}-${tab.kind}-panel`
		}));
		$[7] = t;
		$[8] = tabsId;
		$[9] = t4;
	} else t4 = $[9];
	const items = t4;
	let t5;
	if ($[10] !== page) {
		t5 = tabOf(page);
		$[10] = page;
		$[11] = t5;
	} else t5 = $[11];
	const tab_0 = t5;
	const t6 = `box-border flex h-full min-h-0 w-full min-w-0 max-w-full flex-col items-center px-[clamp(20px,4vw,48px)] text-[13px] leading-5 text-(--dsw-alias-label-primary) [&_*]:box-border ${graphFullscreen ? "overflow-hidden" : "overflow-y-auto"}`;
	let t7;
	if ($[12] === Symbol.for("react.memo_cache_sentinel")) {
		t7 = { fontFamily: "var(--dsw-font-family, -apple-system, BlinkMacSystemFont, \"Segoe UI\", \"Microsoft YaHei\", sans-serif)" };
		$[12] = t7;
	} else t7 = $[12];
	let t8;
	if ($[13] !== t) {
		t8 = t("title");
		$[13] = t;
		$[14] = t8;
	} else t8 = $[14];
	let t9;
	if ($[15] !== t8) {
		t9 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h1", {
			className: "text-xl leading-7 font-semibold",
			children: t8
		});
		$[15] = t8;
		$[16] = t9;
	} else t9 = $[16];
	let t10;
	if ($[17] !== t) {
		t10 = t("desc");
		$[17] = t;
		$[18] = t10;
	} else t10 = $[18];
	let t11;
	if ($[19] !== t10) {
		t11 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "mt-1 text-[13px] leading-5 text-(--dsw-alias-label-secondary)",
			children: t10
		});
		$[19] = t10;
		$[20] = t11;
	} else t11 = $[20];
	let t12;
	if ($[21] !== t11 || $[22] !== t9) {
		t12 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "min-w-0",
			children: [t9, t11]
		});
		$[21] = t11;
		$[22] = t9;
		$[23] = t12;
	} else t12 = $[23];
	let t13;
	if ($[24] !== refresh) {
		t13 = () => void refresh();
		$[24] = refresh;
		$[25] = t13;
	} else t13 = $[25];
	const t14 = refreshing.loading ? "刷新中…" : "刷新";
	let t15;
	if ($[26] !== refreshing.loading || $[27] !== t13 || $[28] !== t14) {
		t15 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
			variant: "outline",
			size: "sm",
			disabled: refreshing.loading,
			onClick: t13,
			children: t14
		});
		$[26] = refreshing.loading;
		$[27] = t13;
		$[28] = t14;
		$[29] = t15;
	} else t15 = $[29];
	const t16 = opening.loading;
	let t17;
	if ($[30] !== openMain) {
		t17 = () => void openMain();
		$[30] = openMain;
		$[31] = t17;
	} else t17 = $[31];
	let t18;
	if ($[32] !== t) {
		t18 = t("openMainSession");
		$[32] = t;
		$[33] = t18;
	} else t18 = $[33];
	let t19;
	if ($[34] !== opening.loading || $[35] !== t17 || $[36] !== t18) {
		t19 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
			variant: "outline",
			size: "sm",
			disabled: t16,
			onClick: t17,
			children: t18
		});
		$[34] = opening.loading;
		$[35] = t17;
		$[36] = t18;
		$[37] = t19;
	} else t19 = $[37];
	let t20;
	if ($[38] !== t15 || $[39] !== t19) {
		t20 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex items-center gap-2",
			children: [t15, t19]
		});
		$[38] = t15;
		$[39] = t19;
		$[40] = t20;
	} else t20 = $[40];
	let t21;
	if ($[41] !== t12 || $[42] !== t20) {
		t21 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-wrap items-start justify-between gap-4",
			children: [t12, t20]
		});
		$[41] = t12;
		$[42] = t20;
		$[43] = t21;
	} else t21 = $[43];
	let t22;
	if ($[44] !== t) {
		t22 = t("tabsLabel");
		$[44] = t;
		$[45] = t22;
	} else t22 = $[45];
	let t23;
	if ($[46] !== items || $[47] !== navigate || $[48] !== t22 || $[49] !== tab_0) {
		t23 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "w-full min-w-0 overflow-x-auto",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.SegmentedTabs, {
				size: "sm",
				items,
				value: tab_0,
				onChange: navigate,
				label: t22,
				className: "w-fit"
			})
		});
		$[46] = items;
		$[47] = navigate;
		$[48] = t22;
		$[49] = tab_0;
		$[50] = t23;
	} else t23 = $[50];
	let t24;
	if ($[51] !== t21 || $[52] !== t23) {
		t24 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
			className: "flex w-full min-w-0 max-w-270 flex-none flex-col gap-5 pt-7",
			children: [t21, t23]
		});
		$[51] = t21;
		$[52] = t23;
		$[53] = t24;
	} else t24 = $[53];
	const t25 = `${tabsId}-${tab_0}-panel`;
	const t26 = `${tabsId}-${tab_0}`;
	let t27;
	if ($[54] !== opening.error) {
		t27 = opening.error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			children: opening.error.message
		});
		$[54] = opening.error;
		$[55] = t27;
	} else t27 = $[55];
	let t28;
	if ($[56] === Symbol.for("react.memo_cache_sentinel")) {
		t28 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Case, {
			cond: "overview",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Overview, {})
		});
		$[56] = t28;
	} else t28 = $[56];
	let t29;
	if ($[57] === Symbol.for("react.memo_cache_sentinel")) {
		t29 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Case, {
			cond: "ticket",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Ticket, {})
		});
		$[57] = t29;
	} else t29 = $[57];
	const t30 = selectedTicketId ?? "none";
	let t31;
	if ($[58] !== t30) {
		t31 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Case, {
			cond: "ticket/detail",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TicketDetail, {}, t30)
		});
		$[58] = t30;
		$[59] = t31;
	} else t31 = $[59];
	let t32;
	if ($[60] === Symbol.for("react.memo_cache_sentinel")) {
		t32 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Case, {
			cond: "trigger",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Trigger, {})
		});
		$[60] = t32;
	} else t32 = $[60];
	let t33;
	if ($[61] === Symbol.for("react.memo_cache_sentinel")) {
		t33 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Case, {
			cond: "trigger/detail",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TriggerDetail, {})
		});
		$[61] = t33;
	} else t33 = $[61];
	let t34;
	if ($[62] === Symbol.for("react.memo_cache_sentinel")) {
		t34 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Case, {
			cond: "channel",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Channel, {})
		});
		$[62] = t34;
	} else t34 = $[62];
	let t35;
	if ($[63] === Symbol.for("react.memo_cache_sentinel")) {
		t35 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Case, {
			cond: "channel/detail",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChannelDetail, {})
		});
		$[63] = t35;
	} else t35 = $[63];
	let t36;
	if ($[64] === Symbol.for("react.memo_cache_sentinel")) {
		t36 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Case, {
			cond: "setting",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Setting, {})
		});
		$[64] = t36;
	} else t36 = $[64];
	let t37;
	if ($[65] !== page || $[66] !== t31) {
		t37 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Switch$3, {
			value: page,
			children: [
				t28,
				t29,
				t31,
				t32,
				t33,
				t34,
				t35,
				t36
			]
		});
		$[65] = page;
		$[66] = t31;
		$[67] = t37;
	} else t37 = $[67];
	let t38;
	if ($[68] !== t25 || $[69] !== t26 || $[70] !== t27 || $[71] !== t37) {
		t38 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			id: t25,
			role: "tabpanel",
			"aria-labelledby": t26,
			className: "mt-6 flex w-full min-w-0 max-w-270 flex-none flex-col gap-6",
			children: [t27, t37]
		});
		$[68] = t25;
		$[69] = t26;
		$[70] = t27;
		$[71] = t37;
		$[72] = t38;
	} else t38 = $[72];
	let t39;
	if ($[73] !== t24 || $[74] !== t38 || $[75] !== t6) {
		t39 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "relative flex h-full min-h-0 w-full min-w-0 flex-col",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
				className: t6,
				style: t7,
				children: [t24, t38]
			})
		});
		$[73] = t24;
		$[74] = t38;
		$[75] = t6;
		$[76] = t39;
	} else t39 = $[76];
	return t39;
}
function _temp4(state_2) {
	return state_2.graph.fullscreen;
}
function _temp3(state_1) {
	return state_1.overview.view;
}
function _temp2$1(state_0) {
	return state_0.navigation.page;
}
function _temp$2(state) {
	return state.navigation.ticketId;
}
// src/client/store/index.ts
const store = (0, _deepseek_ai_dsh_client_store.defineStore)({
	init: () => {
		const saved = {
			administrators: [],
			inferred: "observe",
			maxWorkers: 10,
			backgroundLimitMinutes: 30,
			autoMerge: false,
			autoMergeMaxLines: 200,
			autoArchiveWorkers: false,
			deliveryMaxAttempts: 3,
			deliveryRetryCeilingSeconds: 60
		};
		return {
			navigation: {
				page: "overview",
				ticketId: null,
				returnTo: "overview"
			},
			channel: { selected: null },
			overview: { view: "recent" },
			setting: {
				section: "general",
				saved,
				draft: { ...saved },
				notice: null,
				invalid: false
			},
			ticket: {
				openFilter: null,
				filters: {
					query: "",
					channel: "all",
					projectId: "all",
					status: "all",
					hasPrOnly: false
				}
			},
			trigger: {
				selectedId: null,
				openFilter: null,
				filters: {
					query: "",
					channel: "all",
					status: "all",
					kind: "all",
					mentionedOnly: false
				}
			},
			graph: {
				zoom: 1,
				x: 0,
				y: 0,
				selectedId: null,
				fullscreen: false
			}
		};
	},
	actions: {
		receiveGeneralSettings: (draft, administrators) => {
			draft.setting.saved.administrators = [...administrators];
			draft.setting.draft.administrators = [...administrators];
			draft.setting.invalid = false;
			draft.setting.notice = "saved";
		},
		receiveSettings: (draft, value, section) => {
			draft.setting.saved = value;
			for (const key of GROUPS[section]) Object.assign(draft.setting.draft, { [key]: value[key] });
			draft.setting.draft.administrators = [...value.administrators];
			draft.setting.invalid = false;
			draft.setting.notice = "saved";
		},
		go: (draft, page) => {
			draft.navigation.page = page;
			draft.ticket.openFilter = null;
			draft.trigger.openFilter = null;
			draft.graph.fullscreen = false;
			if (page !== "ticket/detail") draft.navigation.ticketId = null;
			if (page !== "channel/detail") draft.channel.selected = null;
		},
		openChannel: (draft, kind) => {
			draft.channel.selected = kind;
			draft.navigation.ticketId = null;
			draft.graph.fullscreen = false;
			draft.navigation.page = "channel/detail";
		},
		openTicket: (draft, id) => {
			if (draft.navigation.page !== "ticket/detail") draft.navigation.returnTo = draft.navigation.page === "overview" || draft.navigation.page === "trigger" || draft.navigation.page === "trigger/detail" ? draft.navigation.page : "ticket";
			draft.navigation.ticketId = id;
			draft.channel.selected = null;
			draft.graph.fullscreen = false;
			draft.navigation.page = "ticket/detail";
		},
		openThread: (draft, id) => {
			draft.trigger.selectedId = id;
			draft.navigation.ticketId = null;
			draft.channel.selected = null;
			draft.graph.fullscreen = false;
			draft.navigation.page = "trigger/detail";
		},
		setTicketFilterMenu: (draft, filter) => {
			draft.ticket.openFilter = filter;
		},
		setTicketFilters: (draft, filters) => {
			Object.assign(draft.ticket.filters, filters);
			draft.ticket.openFilter = null;
		},
		resetTicketFilters: (draft) => {
			draft.ticket.openFilter = null;
			draft.ticket.filters = {
				query: "",
				channel: "all",
				projectId: "all",
				status: "all",
				hasPrOnly: false
			};
		},
		setTriggerFilterMenu: (draft, filter) => {
			draft.trigger.openFilter = filter;
		},
		setTriggerFilters: (draft, filters) => {
			Object.assign(draft.trigger.filters, filters);
			draft.trigger.openFilter = null;
		},
		resetTriggerFilters: (draft) => {
			draft.trigger.openFilter = null;
			draft.trigger.filters = {
				query: "",
				channel: "all",
				status: "all",
				kind: "all",
				mentionedOnly: false
			};
		},
		clearSettingNotice: (draft) => {
			draft.setting.notice = null;
		},
		setSettingSection: (draft, section) => {
			draft.setting.section = section;
			draft.setting.invalid = false;
			draft.setting.notice = null;
		},
		editSettings: (draft, patch) => {
			Object.assign(draft.setting.draft, patch);
			if (patch.autoMerge === false && !validSettings({
				...draft.setting.saved,
				autoMergeMaxLines: draft.setting.draft.autoMergeMaxLines
			})) draft.setting.draft.autoMergeMaxLines = draft.setting.saved.autoMergeMaxLines;
			draft.setting.invalid = false;
			draft.setting.notice = null;
		},
		resetSettings: (draft, section) => {
			for (const key of GROUPS[section]) Object.assign(draft.setting.draft, { [key]: draft.setting.saved[key] });
			draft.setting.invalid = false;
			draft.setting.notice = null;
		},
		setOverviewView: (draft, view) => {
			draft.overview.view = view;
			if (view !== "hierarchy") draft.graph.fullscreen = false;
		},
		zoomGraph: (draft, delta) => {
			draft.graph.zoom = Math.max(AGENT_GRAPH.zoomMin, Math.min(AGENT_GRAPH.zoomMax, draft.graph.zoom + delta));
		},
		setGraphView: (draft, view) => {
			draft.graph.zoom = Math.max(AGENT_GRAPH.zoomMin, Math.min(AGENT_GRAPH.zoomMax, view.zoom));
			draft.graph.x = view.x;
			draft.graph.y = view.y;
		},
		panGraph: (draft, x, y) => {
			draft.graph.x += x;
			draft.graph.y += y;
		},
		resetGraph: (draft) => {
			draft.graph.zoom = 1;
			draft.graph.x = 0;
			draft.graph.y = 0;
		},
		setGraphFullscreen: (draft, fullscreen) => {
			draft.graph.fullscreen = fullscreen;
		},
		selectAgent: (draft, id) => {
			draft.graph.selectedId = id;
		}
	}
});
// src/client/ui/agent-preset/presets.ts
/** 只由插件按预设拉起的内部会话使用，不进入新会话选择器。 */
const INTERNAL = /* @__PURE__ */ new Set([
	"manager",
	"supervisor",
	"worker"
]);
/** 官方 Coding Tools 关闭时同样从选择器撤下的内置预设。 */
const CODING_TOOLS = /* @__PURE__ */ new Set(["ptc", "minimal"]);
/** 新会话选择器可见的预设：排除内部角色与加载失败的声明，Coding Tools 关闭时与官方一致地隐藏 PTC / Minimal。 */
function selectablePresets(presets, codingTools) {
	return presets.filter((preset) => preset.broken === void 0 && !INTERNAL.has(preset.id) && (codingTools || !CODING_TOOLS.has(preset.id)));
}
/** 宿主默认预设不可见时的回退：第一个可见预设。 */
function fallbackPreset(presets) {
	return presets.find((preset) => preset.isDefault)?.id ?? presets[0]?.id ?? "";
}
// src/client/ui/agent-preset/seat.tsx
const REFUSAL_HOLD_MS = 8e3;
/** 官方内置预设没有自带 name，按 id 走本插件的字典；其余预设用自己发布的文案。 */
const BUILT_IN_COPY = {
	standard: {
		name: "presetStandardName",
		description: "presetStandardDescription"
	},
	ptc: {
		name: "presetPtcName",
		description: "presetPtcDescription"
	},
	minimal: {
		name: "presetMinimalName",
		description: "presetMinimalDescription"
	},
	cordis: {
		name: "presetCordisName",
		description: "presetCordisDescription"
	}
};
function presetText(preset, t) {
	const copy = preset.name === void 0 ? BUILT_IN_COPY[preset.id] : void 0;
	if (copy !== void 0) return {
		name: t(copy.name),
		description: t(copy.description)
	};
	return {
		name: preset.name ?? preset.id,
		...preset.description === void 0 ? {} : { description: preset.description }
	};
}
/** 新会话选择器背后的一次性预设选择：挑中的预设先落在这，等空白会话出现后再交给宿主。 */
var PresetSeatController = class {
	ctx;
	developerTools;
	store = (0, _deepseek_ai_dsh_client_store.createSnapshotStore)({
		options: [],
		current: "",
		busy: false,
		error: null
	});
	staged;
	generation = 0;
	constructor(ctx, developerTools) {
		this.ctx = ctx;
		this.developerTools = developerTools;
	}
	async load() {
		const generation = ++this.generation;
		const result = await this.ctx.remote.agentPresets.list();
		if (generation !== this.generation) return;
		if (!result.ok) {
			this.set({ error: result.error.message });
			return;
		}
		const options = selectablePresets(result.value.presets, this.developerTools.getSnapshot());
		if (this.staged !== void 0 && !options.some((preset) => preset.id === this.staged)) this.staged = void 0;
		this.set({
			options,
			current: this.staged ?? presetOf(this.mainBlankSession()) ?? fallbackPreset(options),
			error: null
		});
		this.reconcile();
	}
	select(id) {
		if (this.store.getSnapshot().busy || !this.store.getSnapshot().options.some((preset) => preset.id === id)) return;
		this.staged = id;
		this.set({
			current: id,
			error: null
		});
		this.apply();
	}
	/** 会话列表或 Coding Tools 变化后，把舞台选择交给当前空白会话，并纠正隐藏的宿主默认。 */
	reconcile() {
		const options = this.store.getSnapshot().options;
		if (this.staged !== void 0) {
			this.apply();
			return;
		}
		if (!options.length) return;
		const session = this.mainBlankSession();
		const actual = presetOf(session);
		if (session?.blank && actual !== void 0 && !options.some((preset) => preset.id === actual)) {
			this.select(fallbackPreset(options));
			return;
		}
		const current = actual !== void 0 && options.some((preset) => preset.id === actual) ? actual : this.store.getSnapshot().current;
		if (current !== this.store.getSnapshot().current) this.set({ current });
	}
	dismiss() {
		if (this.store.getSnapshot().error !== null) this.set({ error: null });
	}
	set(patch) {
		this.store.set({
			...this.store.getSnapshot(),
			...patch
		});
	}
	mainBlankSession() {
		return Object.values(this.ctx.sessions.list.getSnapshot().byId).find((session) => session.blank && (session.retainedBy.mainView ?? 0) > 0);
	}
	async apply() {
		const staged = this.staged;
		if (staged === void 0 || this.store.getSnapshot().busy) return;
		const session = this.mainBlankSession();
		if (!session) return;
		if (presetOf(session) === staged) {
			this.staged = void 0;
			return;
		}
		this.set({
			busy: true,
			error: null
		});
		const result = await this.ctx.remote.agentPresets.select(session.id, staged);
		if (result.ok) {
			this.staged = void 0;
			this.set({
				busy: false,
				current: result.value
			});
			return;
		}
		this.staged = void 0;
		this.set({
			busy: false,
			error: result.error.message,
			current: presetOf(session) ?? fallbackPreset(this.store.getSnapshot().options)
		});
	}
};
function PresetSeat({ sessionId, useSessionRetainInfo, load, select, dismiss, usePresetSeat, t }) {
	const main = useSessionRetainInfo((info) => sessionId === void 0 || (info?.retainedBy.mainView ?? 0) > 0);
	const state = usePresetSeat((snapshot) => snapshot);
	const [open, setOpen] = (0, react.useState)(false);
	(0, react.useEffect)(() => {
		if (main) load();
	}, [main, load]);
	if (!main || state.options.length === 0) return null;
	const chosenText = presetText(state.options.find((option) => option.id === state.current) ?? state.options[0], t);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Menu, {
		open: open && state.options.length > 0,
		onClose: () => {
			setOpen(false);
		},
		items: state.options.map((option_0) => {
			const text = presetText(option_0, t);
			return {
				id: option_0.id,
				label: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					className: "flex max-w-70 flex-col gap-0.5",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "text-[13px] leading-5 text-(--dsw-alias-label-primary)",
						children: text.name
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "whitespace-normal text-xs leading-4 text-(--dsw-alias-label-caption)",
						children: text.description ?? t("presetNoDescription")
					})]
				})
			};
		}),
		selectedId: state.current,
		onSelect: (id) => {
			setOpen(false);
			select(id);
		},
		align: "start",
		portal: true,
		className: "min-w-13.5 max-w-full",
		anchor: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
			type: "button",
			className: "inline-flex min-h-7 max-w-60 min-w-0 cursor-pointer items-center gap-1 rounded-(--dsw-radius-sm) border-0 bg-transparent px-2 text-[13px] leading-5 font-medium whitespace-nowrap text-(--dsw-alias-label-primary) hover:bg-(--dsw-alias-interactive-bg-hover) aria-[expanded=true]:bg-(--dsw-alias-interactive-bg-hover) disabled:cursor-default disabled:text-(--dsw-alias-label-quaternary)",
			"aria-haspopup": "menu",
			"aria-expanded": open && state.options.length > 0,
			title: state.error ?? t("presetHint"),
			disabled: state.busy || state.options.length === 0,
			onClick: () => {
				setOpen((value) => !value);
			},
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconAgentPresetOutlineRegular, {
					size: 16,
					className: "shrink-0 text-(--dsw-alias-label-primary)"
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "min-w-0 overflow-hidden text-ellipsis whitespace-nowrap",
					children: chosenText.name
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconChevronDownOutlineRegular, {
					size: 14,
					className: "shrink-0 text-(--dsw-alias-label-caption)"
				})
			]
		})
	}), state.error !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Toast, {
		text: t("presetSwitchFailed", { reason: state.error }),
		icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconWarningOutlineRegular, { size: 16 }),
		holdMs: REFUSAL_HOLD_MS,
		anchor: document.querySelector("[data-composer-card]"),
		onDone: dismiss
	}, state.error)] });
}
function presetOf(session) {
	const value = session?.projectionValues?.agentPreset;
	return typeof value === "string" ? value : void 0;
}
// src/client/ui/mailbox/notification.tsx
function Notification$1(t0) {
	const $ = (0, react_compiler_runtime.c)(49);
	const { node } = t0;
	const { t } = useTranslation();
	const [open, setOpen] = (0, react.useState)(false);
	const bodyId = (0, react.useId)();
	let t1;
	let t10;
	let t11;
	let t12;
	let t2;
	let t3;
	let t4;
	let t5;
	let t6;
	let t7;
	let t8;
	let t9;
	if ($[0] !== bodyId || $[1] !== node.data.time || $[2] !== open || $[3] !== t) {
		const date = new Date(node.data.time);
		t11 = "min-w-0 rounded-(--dsw-radius-xl) border-[0.5px] border-solid border-(--dsw-alias-border-l1) bg-[var(--dsw-alias-turn-trigger-bg,var(--dsw-alias-markdown-code-block))] transition-colors duration-100 ease-[ease] hover:bg-[var(--dsw-alias-turn-trigger-bg-hover,var(--dsw-alias-interactive-bg-hover))] motion-reduce:transition-none";
		t12 = true;
		t4 = "flex w-full cursor-pointer items-center gap-2.5 border-0 bg-transparent px-4 py-3 text-left text-(--dsw-alias-label-tertiary) [font:inherit] transition-colors duration-100 ease-[ease] hover:text-(--dsw-alias-label-secondary) motion-reduce:transition-none";
		t5 = "button";
		t6 = open;
		t7 = bodyId;
		if ($[16] !== open) {
			t8 = () => setOpen(!open);
			$[16] = open;
			$[17] = t8;
		} else t8 = $[17];
		if ($[18] === Symbol.for("react.memo_cache_sentinel")) {
			t9 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "inline-flex shrink-0 text-inherit",
				"aria-hidden": true,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconContextInjectionOutlineRegular, { size: 14 })
			});
			$[18] = t9;
		} else t9 = $[18];
		let t13;
		if ($[19] !== t) {
			t13 = t("mailboxNotification");
			$[19] = t;
			$[20] = t13;
		} else t13 = $[20];
		if ($[21] !== t13) {
			t10 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "min-w-0 flex-1 text-[length:var(--dsh-content-font-size,14px)] [overflow-wrap:anywhere]",
				children: t13
			});
			$[21] = t13;
			$[22] = t10;
		} else t10 = $[22];
		t1 = "ml-auto shrink-0 text-inherit [font:var(--dsw-font-xxs-12)]";
		t2 = date.toISOString();
		t3 = date.toLocaleTimeString([], {
			hour: "2-digit",
			minute: "2-digit"
		});
		$[0] = bodyId;
		$[1] = node.data.time;
		$[2] = open;
		$[3] = t;
		$[4] = t1;
		$[5] = t10;
		$[6] = t11;
		$[7] = t12;
		$[8] = t2;
		$[9] = t3;
		$[10] = t4;
		$[11] = t5;
		$[12] = t6;
		$[13] = t7;
		$[14] = t8;
		$[15] = t9;
	} else {
		t1 = $[4];
		t10 = $[5];
		t11 = $[6];
		t12 = $[7];
		t2 = $[8];
		t3 = $[9];
		t4 = $[10];
		t5 = $[11];
		t6 = $[12];
		t7 = $[13];
		t8 = $[14];
		t9 = $[15];
	}
	let t13;
	if ($[23] !== t1 || $[24] !== t2 || $[25] !== t3) {
		t13 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("time", {
			className: t1,
			dateTime: t2,
			children: t3
		});
		$[23] = t1;
		$[24] = t2;
		$[25] = t3;
		$[26] = t13;
	} else t13 = $[26];
	const t14 = open ? "shrink-0 rotate-180 text-inherit" : "shrink-0 text-inherit";
	let t15;
	if ($[27] !== t14) {
		t15 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconChevronDownOutlineRegular, {
			size: 12,
			className: t14
		});
		$[27] = t14;
		$[28] = t15;
	} else t15 = $[28];
	let t16;
	if ($[29] !== t10 || $[30] !== t13 || $[31] !== t15 || $[32] !== t4 || $[33] !== t5 || $[34] !== t6 || $[35] !== t7 || $[36] !== t8 || $[37] !== t9) {
		t16 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
			className: t4,
			type: t5,
			"aria-expanded": t6,
			"aria-controls": t7,
			onClick: t8,
			children: [
				t9,
				t10,
				t13,
				t15
			]
		});
		$[29] = t10;
		$[30] = t13;
		$[31] = t15;
		$[32] = t4;
		$[33] = t5;
		$[34] = t6;
		$[35] = t7;
		$[36] = t8;
		$[37] = t9;
		$[38] = t16;
	} else t16 = $[38];
	let t17;
	if ($[39] !== bodyId || $[40] !== node.data.data || $[41] !== open || $[42] !== t) {
		t17 = open && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			id: bodyId,
			className: "pb-3 pl-10 pr-4",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: "my-2 text-(--dsw-alias-label-secondary) [font:var(--dsw-font-xxs-12)]",
				children: t("mailboxNotificationDescription")
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "max-h-60 overflow-auto whitespace-pre-wrap [overflow-wrap:anywhere] [font:var(--dsw-font-xxs-12)]",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: "m-0 whitespace-pre-wrap text-(--dsw-alias-label-secondary) [font:inherit] [overflow-wrap:anywhere]",
					children: node.data.data.content.filter(_temp$1).map(_temp2).join("\n")
				})
			})]
		});
		$[39] = bodyId;
		$[40] = node.data.data;
		$[41] = open;
		$[42] = t;
		$[43] = t17;
	} else t17 = $[43];
	let t18;
	if ($[44] !== t11 || $[45] !== t12 || $[46] !== t16 || $[47] !== t17) {
		t18 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
			className: t11,
			"data-turn-trigger": t12,
			children: [t16, t17]
		});
		$[44] = t11;
		$[45] = t12;
		$[46] = t16;
		$[47] = t17;
		$[48] = t18;
	} else t18 = $[48];
	return t18;
}
function _temp2(block_0) {
	return block_0.text;
}
function _temp$1(block) {
	return block.type === "text";
}
// src/client/ui/mailbox/panel.tsx
/** 事件只是「可能变了」的信号：合并成一次请求，避免流式输出时把 mailbox 打成刷屏。 */
const REFRESH_DELAY_MS = 250;
function Panel({ sessionId }) {
	const ctx = useDshContext();
	const { t } = useTranslation();
	const [collapsed, setCollapsed] = (0, react.useState)(true);
	const listId = (0, react.useId)();
	const managed = (0, _tanstack_react_query.useQuery)({
		queryKey: keys.sessionRole,
		queryFn: () => getApiSupermeshSessionRole()
	}).data?.sessions.some((session) => session.sessionId === sessionId) === true;
	const { state: mailbox, execute, error: error_0 } = useAsyncState(async (signal) => {
		try {
			const { mailbox: result } = await getApiSupermeshSessionIdMailbox({ id: sessionId }, { signal });
			return !signal.aborted && result?.sessionId === sessionId && Array.isArray(result.messages) ? result : null;
		} catch (error) {
			if (signal.aborted) return null;
			throw error;
		}
	}, null, {
		immediate: false,
		resetOnExecute: false
	});
	(0, react.useEffect)(() => {
		if (!managed) return;
		const reference = ctx.sessions.retain(sessionId, { source: "supermeshMailbox" });
		const events = reference.binding.eventSource;
		const controller = new AbortController();
		let timer;
		let running = false;
		let queued = false;
		const refresh = () => {
			if (running) {
				queued = true;
				return;
			}
			running = true;
			execute(0, controller.signal).catch(() => void 0).finally(() => {
				running = false;
				if (queued && !controller.signal.aborted) {
					queued = false;
					timer = setTimeout(refresh, REFRESH_DELAY_MS);
				}
			});
		};
		const schedule = () => {
			timer ??= setTimeout(refresh, REFRESH_DELAY_MS);
		};
		const unsubscribe = events.subscribe(() => {
			const { change } = events.getSnapshot();
			if (change.kind === "settle-assistant" || change.entries.some((entry) => entry.type === "event")) schedule();
		});
		refresh();
		return () => {
			unsubscribe();
			if (timer) clearTimeout(timer);
			controller.abort();
			reference.release();
		};
	}, [
		ctx.sessions,
		sessionId,
		execute,
		managed
	]);
	if (error_0 || mailbox?.sessionId !== sessionId || mailbox.pendingCount === 0 || mailbox.messages.length === 0) return null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("section", {
		className: "box-border flex-none overflow-hidden mx-auto w-[calc(100%_-_var(--dsh-composer-side-clearance)_-_var(--dsh-composer-side-clearance)_-_var(--dsh-composer-dock-inset)_-_var(--dsh-composer-dock-inset)_-_var(--dsh-composer-dock-inset)_-_var(--dsh-composer-dock-inset))] max-w-[calc(var(--dsh-composer-card-max-width)_-_var(--dsh-composer-dock-inset)_-_var(--dsh-composer-dock-inset)_-_var(--dsh-composer-dock-inset)_-_var(--dsh-composer-dock-inset))] border-0 rounded-(--dsw-radius-lg) bg-(--dsw-specific-menu) [backdrop-filter:var(--dsw-menu-backdrop-filter)] shadow-(--dsw-elevation-panel) [--dsw-elevation-stroke-color:var(--dsw-alias-border-l1)] [--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2)] [--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2)]",
		"aria-label": t("mailboxTitle"),
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-col gap-2 px-3 py-1.5",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
				type: "button",
				className: "flex items-center gap-2.5 w-full p-0 border-0 bg-transparent text-left cursor-pointer",
				"aria-expanded": !collapsed,
				"aria-controls": listId,
				onClick: () => setCollapsed((value) => !value),
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "grid shrink-0 place-items-center text-(--dsw-alias-label-tertiary)",
						"aria-hidden": true,
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
							width: "16",
							height: "16",
							viewBox: "0 0 24 24",
							fill: "none",
							stroke: "currentColor",
							strokeWidth: "1.5",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("rect", {
								x: "3",
								y: "5",
								width: "18",
								height: "14",
								rx: "2"
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "m3 6 9 7 9-7" })]
						})
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "shrink-0 text-[13px] leading-6 font-medium text-(--dsw-alias-label-primary)",
						children: t("mailboxTitle")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "flex-[1_1_auto] min-w-0 overflow-hidden text-[13px] leading-5 font-normal text-(--dsw-alias-label-tertiary) truncate",
						children: t("mailboxPending", { count: mailbox.pendingCount })
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "grid shrink-0 place-items-center text-(--dsw-alias-label-tertiary)",
						"aria-hidden": true,
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
							width: "16",
							height: "16",
							viewBox: "0 0 24 24",
							fill: "none",
							stroke: "currentColor",
							strokeWidth: "1.5",
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: collapsed ? "m6 15 6-6 6 6" : "m6 9 6 6 6-6" })
						})
					})
				]
			}), !collapsed && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
				id: listId,
				className: "flex flex-col gap-2 m-0 p-0 list-none max-h-45 overflow-y-auto",
				children: mailbox.messages.map((message) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
					className: "flex items-center gap-2.5 min-w-0 text-[13px] leading-5 text-(--dsw-alias-label-secondary)",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "grid shrink-0 place-items-center size-4",
						role: "img",
						"aria-label": t(message.status === "stalled" ? "mailboxStalled" : "mailboxPendingStatus"),
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							"aria-hidden": "true",
							className: "relative inline-block flex-none size-2.5 text-(--dsw-alias-state-success-primary) after:content-[''] after:absolute after:inset-[20%] after:rounded-full after:[corner-shape:round] after:bg-current"
						})
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "min-w-0 overflow-hidden truncate",
						title: message.message,
						children: message.title ?? message.message
					})]
				}, message.id))
			})]
		})
	});
}
// src/client/index.tsx
function SessionRoleIcon(t0) {
	const $ = (0, react_compiler_runtime.c)(5);
	const { sessionId } = t0;
	let t1;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t1 = {
			queryKey: keys.sessionRole,
			queryFn: _temp
		};
		$[0] = t1;
	} else t1 = $[0];
	const { data } = (0, _tanstack_react_query.useQuery)(t1);
	const role = data?.sessions.find((session) => session.sessionId === sessionId)?.role;
	if (role === "main") {
		let t2;
		if ($[1] === Symbol.for("react.memo_cache_sentinel")) {
			t2 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(GitForkIcon, {});
			$[1] = t2;
		} else t2 = $[1];
		return t2;
	}
	if (role === "project") {
		let t2;
		if ($[2] === Symbol.for("react.memo_cache_sentinel")) {
			t2 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Layers2Icon, {});
			$[2] = t2;
		} else t2 = $[2];
		return t2;
	}
	if (role === "supervisor") {
		let t2;
		if ($[3] === Symbol.for("react.memo_cache_sentinel")) {
			t2 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(UsersRoundIcon, {});
			$[3] = t2;
		} else t2 = $[3];
		return t2;
	}
	if (role === "worker") {
		let t2;
		if ($[4] === Symbol.for("react.memo_cache_sentinel")) {
			t2 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(AgentIcon, {});
			$[4] = t2;
		} else t2 = $[4];
		return t2;
	}
	return null;
}
function _temp() {
	return getApiSupermeshSessionRole();
}
const PANEL_ID = "dsh-supermesh";
const NS = "dshSupermesh";
const inject = [
	"slots",
	"locale",
	"sessions",
	"layout",
	"uiWorkspace",
	"uiConversation",
	"configForms",
	"remote",
	"remote.agentPresets"
];
function apply(ctx) {
	ctx.effect(() => ctx.locale.register(NS, dicts), `${NS}: dictionaries`);
	const definition = {
		kind: "supermesh-mailbox-notification",
		target: "chat",
		match: (event) => event.type === "user/message" && event.data.source.kind === "supermesh-mailbox" && event.data.source.form === "notice" ? {
			id: String(event.data.id),
			role: "start",
			exclusive: true
		} : null,
		start: (_, match) => match.event,
		update: (context) => context.state,
		buildViewNode: (context) => context.state && context.start ? {
			key: context.key,
			kind: "supermesh-mailbox-notification",
			id: context.id,
			target: "chat",
			anchorSeq: context.state.seq,
			location: context.start.location,
			visibility: "visible",
			groupTree: "input",
			data: context.state
		} : null
	};
	ctx.effect(() => ctx.uiConversation.events.register(definition), "supermesh:mailbox-notification");
	const t = ctx.locale.bind(NS);
	ctx.slots.inject("main", () => ctx.slots.register({
		name: "main",
		key: PANEL_ID,
		locale: NS,
		store
	}, (props) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_tanstack_react_query.QueryClientProvider, {
		client,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PluginContext.Provider, {
			value: {
				ctx,
				t: props.t,
				useStore: props.useStore,
				actions: props.actions
			},
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Panel$1, {})
		})
	})));
	const presetSeat = new PresetSeatController(ctx, ctx.configForms.developerTools.enabled);
	ctx.effect(() => ctx.sessions.list.subscribe(() => presetSeat.reconcile()), "supermesh:preset-seat:sessions");
	ctx.effect(() => ctx.configForms.developerTools.enabled.subscribe(() => void presetSeat.load()), "supermesh:preset-seat:developer-tools");
	ctx.slots.inject("conversation.hero.agentPreset", () => ctx.slots.register({
		name: "conversation.hero.agentPreset",
		priority: -10,
		locale: NS,
		inject: () => ({
			hooks: { presetSeat: presetSeat.store },
			load: () => presetSeat.load(),
			select: (id) => {
				presetSeat.select(id);
			},
			dismiss: () => {
				presetSeat.dismiss();
			}
		})
	}, PresetSeat));
	ctx.slots.inject("conversation.chat.node", () => ctx.slots.register({
		name: "conversation.chat.node",
		key: "supermesh-mailbox-notification",
		locale: NS
	}, (props) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PluginContext.Provider, {
		value: {
			ctx,
			t: props.t
		},
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Notification$1, { node: props.node })
	})));
	ctx.slots.inject("conversation.input.dock", () => ctx.slots.register({
		name: "conversation.input.dock",
		id: "supermesh-mailbox",
		order: 1,
		locale: NS
	}, (props) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_tanstack_react_query.QueryClientProvider, {
		client,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PluginContext.Provider, {
			value: {
				ctx,
				t: props.t
			},
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Panel, { sessionId: props.sessionId })
		}, props.sessionId)
	})));
	ctx.slots.inject("sidebar.session.row.leading", () => ctx.slots.register({
		name: "sidebar.session.row.leading",
		id: `${PANEL_ID}:role-icon`,
		order: 10,
		locale: NS
	}, (props) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_tanstack_react_query.QueryClientProvider, {
		client,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PluginContext.Provider, {
			value: {
				ctx,
				t: props.t
			},
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SessionRoleIcon, { sessionId: props.sessionId })
		})
	})));
	ctx.slots.inject("sidebar.panellist", () => ctx.slots.register({
		name: "sidebar.panellist",
		id: PANEL_ID,
		order: 10,
		label: () => t("panel"),
		locale: NS
	}, ({ size }) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SupermeshIcon, {
		width: size,
		height: size
	})));
}
exports.apply = apply;
exports.inject = inject;

return module.exports;}});
//# sourceMappingURL=client.cjs.map