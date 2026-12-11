window.__ModuleLoader__.load({id:"dsh-supermesh",factory:(require)=>{var module={exports:{}};var exports=module.exports;
Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
let react_compiler_runtime = require("react-compiler-runtime");
let _tanstack_react_query = require("@tanstack/react-query");
let react_jsx_runtime = require("react/jsx-runtime");
let react = require("react");
require("react-dom");
let _deepseek_ai_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");
let recharts = require("recharts");
let dsh_unified_model = require("dsh-unified-model");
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
/** @method put */
async function putApiSupermeshProjectIdSession(paths, config) {
	const response = await fetch(`/api/supermesh/project/${paths.id}/session`, {
		method: "PUT",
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
async function getApiSupermeshChatMember(query, config) {
	const querystr = new URLSearchParams(Object.entries(query || {}));
	const response = await fetch(`/api/supermesh/chat/member?${querystr}`, { ...config });
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method get */
async function getApiSupermeshChatRoom(query, config) {
	const querystr = new URLSearchParams(Object.entries(query || {}));
	const response = await fetch(`/api/supermesh/chat/room?${querystr}`, { ...config });
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method get */
async function getApiSupermeshChatRoomChannelIdChatId(paths, query, config) {
	const querystr = new URLSearchParams(Object.entries(query || {}));
	const response = await fetch(`/api/supermesh/chat/room/${paths.channelId}/${paths.chatId}?${querystr}`, { ...config });
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method post */
async function postApiSupermeshChatRoomChannelIdChatIdObserve(paths, config) {
	const response = await fetch(`/api/supermesh/chat/room/${paths.channelId}/${paths.chatId}/observe`, {
		method: "POST",
		...config
	});
	if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
	return response.json();
}
/** @method patch */
async function patchApiSupermeshChatObserverCriteria(body, config) {
	const response = await fetch("/api/supermesh/chat/observer/criteria", {
		headers: { "Content-Type": "application/json" },
		method: "PATCH",
		body: JSON.stringify(body),
		...config
	});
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
function QQIcon(props) {
	const $ = (0, react_compiler_runtime.c)(3);
	let t0;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M21.395 15.035a40 40 0 0 0-.803-2.264l-1.079-2.695c.001-.032.014-.562.014-.836C19.526 4.632 17.351 0 12 0S4.474 4.632 4.474 9.241c0 .274.013.804.014.836l-1.08 2.695a39 39 0 0 0-.802 2.264c-1.021 3.283-.69 4.643-.438 4.673.54.065 2.103-2.472 2.103-2.472 0 1.469.756 3.387 2.394 4.771-.612.188-1.363.479-1.845.835-.434.32-.379.646-.301.778.343.578 5.883.369 7.482.189 1.6.18 7.14.389 7.483-.189.078-.132.132-.458-.301-.778-.483-.356-1.233-.646-1.846-.836 1.637-1.384 2.393-3.302 2.393-4.771 0 0 1.563 2.537 2.103 2.472.251-.03.581-1.39-.438-4.673Z" });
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
function WeChatIcon(props) {
	const $ = (0, react_compiler_runtime.c)(3);
	let t0;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M8.691 2.188C3.891 2.188 0 5.476 0 9.53c0 2.212 1.17 4.203 3.002 5.55a.59.59 0 0 1 .213.665l-.39 1.48c-.019.07-.048.141-.048.213 0 .163.13.295.29.295a.326.326 0 0 0 .167-.054l1.903-1.114a.864.864 0 0 1 .717-.098 10.16 10.16 0 0 0 2.837.403c.276 0 .543-.027.811-.05-.857-2.578.157-4.972 1.932-6.446 1.703-1.415 3.882-1.98 5.853-1.838-.576-3.583-4.196-6.348-8.596-6.348zM5.785 5.991c.642 0 1.162.529 1.162 1.18a1.17 1.17 0 0 1-1.162 1.178A1.17 1.17 0 0 1 4.623 7.17c0-.651.52-1.18 1.162-1.18zm5.813 0c.642 0 1.162.529 1.162 1.18a1.17 1.17 0 0 1-1.162 1.178 1.17 1.17 0 0 1-1.162-1.178c0-.651.52-1.18 1.162-1.18zm5.34 2.867c-1.797-.052-3.746.512-5.28 1.786-1.72 1.428-2.687 3.72-1.78 6.22.942 2.453 3.666 4.229 6.884 4.229.826 0 1.622-.12 2.361-.336a.722.722 0 0 1 .598.082l1.584.926a.272.272 0 0 0 .14.047c.134 0 .24-.111.24-.247 0-.06-.023-.12-.038-.177l-.327-1.233a.582.582 0 0 1-.023-.156.49.49 0 0 1 .201-.398C23.024 18.48 24 16.82 24 14.98c0-3.21-2.931-5.837-6.656-6.088V8.89c-.135-.01-.27-.027-.407-.03zm-2.53 3.274c.535 0 .969.44.969.982a.976.976 0 0 1-.969.983.976.976 0 0 1-.969-.983c0-.542.434-.982.97-.982zm4.844 0c.535 0 .969.44.969.982a.976.976 0 0 1-.969.983.976.976 0 0 1-.969-.983c0-.542.434-.982.969-.982z" });
		$[0] = t0;
	} else t0 = $[0];
	let t1;
	if ($[1] !== props) {
		t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
			width: 24,
			height: 24,
			viewBox: "0 0 24 24",
			xmlns: "http://www.w3.org/2000/svg",
			fill: "#07C160",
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
// ../trigger-highlight-ui-followup/node_modules/.pnpm/@reause+shared@0.1.9_react@18.3.1/node_modules/@reause/shared/dist/index.js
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
// ../trigger-highlight-ui-followup/node_modules/.pnpm/@reause+core@0.1.9_react@18.3.1/node_modules/@reause/core/dist/index.js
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
	chat: ["chat"],
	chatMembers: (channelId) => [
		"chat",
		"members",
		channelId
	],
	chatRooms: (filters) => filters ? [
		"chat",
		"rooms",
		filters
	] : ["chat", "rooms"],
	chatRoomDetail: (channelId, chatId, filters) => filters ? [
		"chat",
		"room",
		channelId,
		chatId,
		filters
	] : [
		"chat",
		"room",
		channelId,
		chatId
	],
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
		openProjectSession: "打开项目会话",
		openProjectSessionLoading: "正在载入项目…",
		openProjectSessionEmpty: "暂无项目",
		openProjectSessionFailed: "打开项目会话失败",
		inboxPush: "Inbox 推送",
		inboxPushFailed: "Inbox 推送开关保存失败，请重试。",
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
		tabChats: "群聊",
		tabChannels: "渠道",
		tabSettings: "设置",
		settingDescription: "管理管理员、项目范围、智能体与运行参数。",
		settingNavigation: "设置分类",
		settingGeneral: "通用设置",
		settingChat: "聊天设置",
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
		settingAgentsObserver: "群聊旁听",
		settingAgentsObserverDesc: "静默过滤群聊闲聊并提炼提案，未指定时沿用主编排或默认模型（最低推理开销）",
		settingAgentsObserverInherited: "沿用默认",
		settingAgentsObserverReset: "跟随默认",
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
		modelTriggerUnset: "未设置（跟随 DSH 默认）",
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
		channelQqDescription: "通过 QQ 机器人接收群聊与私聊消息并协同处理任务。",
		channelWechatDescription: "通过微信 ClawBot（iLink）个人扫码直连，接收私人单聊消息并派发任务。",
		channelLoading: "正在加载渠道配置…",
		channelLoadFailed: "渠道列表加载失败：{error}",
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
		overviewDeliveryTitle: "受阻投递",
		overviewDeliveryHint: "点击标题跳到对应触发并定位失败投递",
		overviewDeliveryOpen: "查看触发",
		overviewDeliveryFallback: "未命名触发",
		overviewDeliveryFailed: "投递失败",
		overviewDeliveryTargetCount: "{count} 个目标受阻",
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
		triggerThreadSource: "来源话题",
		triggerKindPassiveBatch: "群聊旁听",
		copyIdentifier: "复制",
		copiedIdentifier: "已复制",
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
		triggerQq: "QQ",
		triggerWechat: "微信",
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
		presetCordisDescription: "用对话定制 DSH：让 Agent 编写插件，添加新功能或界面；也能组合工具和提示词，创建自己的模式。",
		channelFeishuAvailability: "通过飞书开放平台官方 WebSocket 长连接接收私聊与群聊事件，支持话题回复、交互卡片建单审批与图片附件本地落地，无需配置公网回调地址。",
		channelQqAvailability: "通过 QQ 开放平台官方机器人长连接接收私聊与群聊消息，支持快捷扫码绑定、内联按钮与引用回复建单审批。",
		channelFeishuEnvironment: "飞书 App ID 与 App Secret 保存在宿主凭据服务中，不在前端回显或写入普通配置。",
		channelQqEnvironment: "QQ 机器人凭据保存在宿主凭据服务中；扫码绑定或手动保存后自动建立长连接。",
		channelChatConnectionTitle: "连接与凭据",
		channelChatConnectionDescription: "查看实时长连接状态，配置平台机器人 App ID 与 App Secret。",
		channelChatOnboardingTitle: "连接与凭据配置",
		channelChatOnboardingDescription: "请先绑定或填写机器人凭据；连接成功后将自动解锁触发模式、访问控制与单群覆盖配置。",
		channelChatBindMethod: "连接方式",
		channelChatMethodQr: "快捷扫码绑定（推荐）",
		channelChatMethodManual: "手动填写凭据",
		channelQqSetupSteps: "1. 点击下方按钮并使用手机 QQ 扫码授权，自动创建或绑定机器人；\n2. 绑定完成后会自动保存凭据并建立长连接，页面将自动切换至触发与群聊配置；\n3. 将机器人拉入 QQ 群即可开始使用（手动模式请从 QQ 开放平台复制 App ID 与 App Secret）。",
		channelFeishuSetupSteps: "1. 在飞书开放平台创建企业自建应用并开启「机器人」能力；\n2. 在「事件与回调」中选择「使用长连接接收事件」，订阅 im.message.receive_v1 与卡片回调；\n3. 复制凭证中的 App ID 与 App Secret 填入下方，点击「保存并连接」。",
		channelChatSaveAndConnect: "保存并连接",
		channelChatUpdateCredentials: "更新凭据 / 重新绑定",
		channelChatHideCredentials: "收起凭据设置",
		channelChatStatusConnected: "已连接",
		channelChatStatusConnecting: "连接中…",
		channelChatStatusDisconnected: "未连接",
		channelChatStatusError: "连接异常",
		channelChatConnectionErrorDetail: "连接异常：{error}",
		channelChatBotIdentity: "当前机器人：{name}",
		channelChatEnableSwitch: "启用渠道监听",
		channelChatEnableSwitchHelp: "开启后自动维持平台长连接并按下方策略接收消息。",
		channelChatAppId: "App ID",
		channelChatAppSecret: "App Secret",
		channelChatSecretPlaceholder: "输入平台机器人 App Secret",
		channelChatSecretSavedPlaceholder: "已保存密钥，留空保持不变",
		channelChatCredentialHelp: "凭据保存后，修改下方触发策略、黑白名单或单群规则无需重新输入 App Secret。",
		channelChatCredentialBothRequired: "首次配置或更新密钥时，请同时填写有效的 App ID 与 App Secret。",
		channelChatSaveCredentials: "保存凭据",
		channelChatClearCredentials: "清除凭据",
		channelChatAuthRejected: "凭据验证未通过，请检查 App ID 与 App Secret 是否正确。",
		channelQqQrSectionTitle: "快捷扫码绑定",
		channelQqQrSectionHelp: "使用手机 QQ 扫描二维码即可一键创建或绑定 QQ 机器人，自动保存凭据并建立连接。",
		channelQqQrBind: "扫码绑定 QQ 机器人",
		channelQqQrGenerating: "正在生成二维码…",
		channelQqQrScanHint: "请使用手机 QQ 扫描二维码完成机器人绑定",
		channelQqQrAlt: "QQ 机器人绑定二维码",
		channelQqQrRefresh: "刷新二维码",
		channelQqQrCancel: "取消扫码",
		channelQqQrSucceeded: "扫码绑定成功，已连接机器人 {name}。",
		channelQqQrSucceededGeneric: "扫码绑定成功，凭据已保存。",
		channelQqQrExpired: "二维码已过期，请点击刷新二维码重试。",
		channelQqQrFailed: "扫码绑定失败：{error}",
		channelWechatAvailability: "私人微信单聊渠道（ClawBot / iLink 协议）：仅支持个人单聊，无需配置黑白名单或群聊规则；回复依赖 24 小时消息窗口，主动推送受平台频率限制，主机需保持在线。",
		channelWechatEnvironment: "微信登录 Token 存放于宿主凭据服务，不写入数据库或普通配置；长轮询游标与 24 小时会话 context_token 持久化在插件本地状态目录，加密媒体附件解密后落本地上传目录。",
		channelWechatSetupSteps: "1. 点击下方「微信扫码登录」生成官方 iLink 登录二维码；\n2. 使用手机微信扫码并确认绑定，凭据将自动保存到宿主并启动长轮询；\n3. 直接在微信中向该机器人发送消息即可触发任务或接收回复（登录态失效后在此重新扫码即可）。",
		channelWechatQrSectionTitle: "微信扫码登录",
		channelWechatQrSectionHelp: "使用手机微信扫描二维码即可登录 ClawBot 个人单聊通道，无需手动填写密钥。",
		channelWechatOnboardingTitle: "连接微信",
		channelWechatOnboardingDescription: "扫码确认后将自动保存登录态并开启个人单聊长轮询，无需填写密钥或配置黑白名单。",
		channelWechatConnectionTitle: "连接与登录态",
		channelWechatConnectionDescription: "查看微信长轮询实时状态；若登录态失效或需切换账号，可随时重新扫码登录。",
		channelWechatQrBind: "微信扫码登录",
		channelWechatQrRelogin: "重新扫码登录",
		channelWechatQrGenerating: "正在生成微信二维码…",
		channelWechatQrScanHint: "请使用手机微信扫描二维码完成登录",
		channelWechatQrScannedHint: "已扫码，请在手机微信中点击确认登录",
		channelWechatQrAlt: "微信 ClawBot 登录二维码",
		channelWechatQrSucceeded: "微信登录成功，已连接 {name}。",
		channelWechatQrSucceededGeneric: "微信登录成功，长轮询连接已启动。",
		channelWechatQrFailed: "微信扫码登录失败：{error}",
		channelWechatEnableSwitchHelp: "开启后自动维持微信长轮询连接，收到私人单聊消息直接进入流程。",
		channelWechatPrivateBadge: "私人单聊",
		channelWechatLimitsTitle: "使用说明",
		channelWechatLimitsBody: "· 仅支持个人单聊，不参与群聊旁听，也无需维护黑白名单。\n· 机器人仅能在你发消息后的 24 小时内回复，连续主动推送过多可能被平台限流（ret=-2）。\n· 主机离线期间无法收发消息；若提示登录态过期（ret=-14），点击「重新扫码登录」即可恢复且不会重复投递历史消息。",
		channelChatTriggerTitle: "触发模式配置",
		channelChatTriggerDescription: "控制私聊与 @提及显式触发、群聊被动消息缓冲阈值以及被动建单审批策略。",
		channelChatDirectEnabled: "直接 @ 或私聊触发",
		channelChatDirectEnabledHelp: "私聊机器人或在群聊中明确 @机器人 时立即作为显式触发处理。",
		channelChatPublicGroupChat: "群聊允许全员 @ 聊天（仅管理员可干活）",
		channelChatGroupPublicGroupChat: "全员 @ 聊天",
		channelChatPublicGroupChatHelp: "开启后，群内除黑名单外的普通成员也可 @ 机器人闲聊或日常问答，但不能建单、派活、审批或私聊；关闭后仅管理员可 @。",
		channelChatPersona: "群聊人设与风格（可选）",
		channelChatPersonaPlaceholder: "留空使用默认「自然群友风」（口语短句、禁 Markdown、轻度幽默会接梗）；也可自定义称呼、口吻或性格设定",
		channelChatPersonaHelp: "仅作用于即时通讯聊天回复，不影响 GitHub / GitLab 代码评审风格（最多 2000 字）。",
		channelChatPersonaInvalid: "群聊人设说明不能超过 2000 个字符。",
		channelChatPassiveEnabled: "群聊被动自动触发",
		channelChatPassiveEnabledHelp: "缓冲群内未 @机器人的普通人类消息，达到时间或条数阈值时汇总触发（缓冲为空时不触发）。",
		channelChatPassiveInterval: "间隔时间阈值",
		channelChatPassiveIntervalHelp: "距首条缓冲消息达到该秒数后汇总触发；填 0 禁用时间维度（0–86400 秒）。",
		channelChatPassiveCount: "累计消息条数阈值",
		channelChatPassiveCountHelp: "群内累计缓冲达到该条数后立即汇总触发；填 0 禁用条数维度（0–1000 条）。",
		channelChatMessagesUnit: "条",
		channelChatTicketPolicy: "被动触发建单策略",
		channelChatTicketPolicyHelp: "当主代理从群聊被动消息中识别出可执行事项时，是否必须经人工同意后才创建工单。",
		channelChatPolicyRequireApproval: "必须人允许创建工单（默认）",
		channelChatPolicyRequireApprovalDesc: "同时向原群聊与 Web 待答列表发送确认请求，人工允许后才创建工单",
		channelChatPolicyAutoCreate: "允许自动创建工单",
		channelChatPolicyAutoCreateDesc: "识别出明确任务后无需人工二次确认，直接自动创建工单",
		channelChatThresholdInvalid: "请填写允许范围内的整数（间隔时间 0–86400 秒，累计条数 0–1000 条）。",
		channelChatObserverTitle: "独立旁听与防插话",
		channelChatObserverDescription: "使用轻量无状态旁听调用过滤闲聊，并结合尾静默防抖、发言冷却与每小时预算避免打断群内讨论。",
		channelChatObserverEnabled: "启用独立旁听过滤",
		channelChatObserverEnabledHelp: "在被动缓冲唤醒主编排前先做无状态语义初筛；纯闲聊仅推进水位线并折叠归档，绝不唤醒主编排或建单。",
		channelChatObserverQuietSeconds: "尾静默防抖秒数",
		channelChatObserverQuietSecondsHelp: "达到被动阈值后，等待群内最后一条消息静默满该秒数再触发，避免把连续发言截断（0–3600 秒）。",
		channelChatObserverForceCount: "高负载强制触发条数",
		channelChatObserverForceCountHelp: "群内持续刷屏时累计达到该条数立即强制送审，不受尾静默阻塞；填 0 禁用（0–1000 条）。",
		channelChatObserverForceWait: "高负载强制等待秒数",
		channelChatObserverForceWaitHelp: "达到触发条件但群内始终未静默时，自首条缓冲消息起最长等待该秒数即强制送审；填 0 禁用（0–86400 秒）。",
		channelChatObserverCooldown: "主动发言冷却秒数",
		channelChatObserverCooldownHelp: "同群送达被动提案后的常规冷却期（0–86400 秒）；纯闲聊忽略绝不触发冷却，紧急故障可穿透冷却立即上报。",
		channelChatObserverBudget: "跨群每小时旁听预算",
		channelChatObserverBudgetHelp: "本渠道所有群每小时最多发起旁听模型调用次数，控制小模型调用成本；填 0 表示不限制（0–1000 次）。",
		channelChatObserverCallsUnit: "次/小时",
		channelChatObserverInstructions: "旁听判断补充说明",
		channelChatObserverInstructionsPlaceholder: "例如：关注线上报错、CI 失败与发版阻塞；忽略日常闲聊、表情包与午饭讨论",
		channelChatObserverInstructionsHelp: "指导旁听模型识别有价值事项（最多 2000 字）。主编排也可在对话中动态微调语义规则，但凭据、黑白名单、开关与建单审批始终仅由人工控制。",
		channelChatObserverFocusTopics: "重点关注主题",
		channelChatObserverFocusTopicsHelp: "命中这些主题或短语的讨论优先判定为需要上报（支持中文与空格，按回车或逗号添加，最多 50 项）。",
		channelChatObserverIgnoreTopics: "忽略闲聊主题",
		channelChatObserverIgnoreTopicsHelp: "命中这些主题的日常讨论将归类为闲聊折叠跳过（支持中文与空格，按回车或逗号添加，最多 50 项）。",
		channelChatObserverTopicAdd: "添加主题",
		channelChatObserverTopicPlaceholder: "输入主题短语，回车确认",
		channelChatObserverTopicInvalid: "每项主题需为 1–100 个字符，最多添加 50 项。",
		channelChatObserverInvalid: "请填写允许范围内的旁听整数参数（尾静默 0–3600 秒，强制条数 0–1000 条，强制等待与冷却 0–86400 秒，每小时预算 0–1000 次），且补充说明不超过 2000 字。",
		channelChatAccessTitle: "访问控制与群范围",
		channelChatAccessDescription: "控制监听群范围与管理员/黑名单权限（黑名单优先拦截；仅管理员可私聊、建单派活与审批）。",
		channelChatGroupListenMode: "群监听范围",
		channelChatGroupListenAll: "监听加入的全部群",
		channelChatGroupListenAllowlist: "仅监听下方白名单群",
		channelChatGroupListenAllHelp: "默认监听机器人加入的所有群聊；可在下方单群覆盖规则中停用个别群或定制阈值。",
		channelChatGroupListenAllowlistHelp: "仅监听下方单群规则中已添加且开启监听的群组，其余群消息全部忽略。",
		channelChatAllowUsers: "管理员白名单（留空默认无人可派活）",
		channelChatAllowUsersHelp: "填写平台用户 ID 或通过上方绑定匹配全局管理员后，对应用户才具备私聊、建单派活与审批权限；未配置时普通群友仅在开启「全员 @ 聊天」的群内可聊天。",
		channelChatDenyUsers: "用户黑名单（黑名单优先拦截）",
		channelChatDenyUsersHelp: "黑名单优先级高于白名单；命中用户的消息与审批操作将直接丢弃，不进入群被动缓冲。",
		channelChatUserPlaceholder: "输入用户 ID 或账号名，回车确认",
		channelChatUserInvalid: "请输入有效的用户 ID 或账号名（不含空格或逗号），最多 200 个。",
		channelChatPickMember: "从成员选择",
		channelChatMemberPickerEmpty: "暂无可选成员（成员在群内或私聊发言后会自动出现）",
		channelChatMemberDirect: "私聊",
		channelChatMemberDropped: "最近拦截",
		channelChatMemberBoundTag: "已绑定 {count} 个标识",
		channelChatMemberBoundTo: "已绑定：{account}",
		channelChatBindingsTitle: "成员账号绑定（跨群稳定标识）",
		channelChatBindingsHelp: "将同一人在不同群聊或私聊中的 openid / 用户 ID 绑定到统一账号名；上方黑白名单与审批判定均可直接引用账号名。",
		channelChatBindingAdd: "添加账号绑定",
		channelChatBindingsEmpty: "暂未配置账号绑定",
		channelChatBindingAccountLabel: "账号名",
		channelChatBindingAccountPlaceholder: "例如 Hairyf",
		channelChatBindingIdsLabel: "绑定的平台用户 ID",
		channelChatBindingIdPlaceholder: "输入 openid / 用户 ID，回车确认",
		channelChatBindingRemove: "移除绑定",
		channelChatBindingInvalid: "请为每条绑定填写唯一的非空账号名（不含空格或逗号），且至少绑定一个未重复的平台用户 ID。",
		channelChatLastDropDenied: "最近拦截：用户 {actor} 命中黑名单（{time}）。",
		channelChatLastDropNotAllowed: "最近拦截：用户 {actor} 不在白名单中（{time}）。",
		channelChatLastDropGeneric: "最近拦截：{actor}（原因：{reason}，{time}）。",
		channelChatLastDropAddAllow: "加入白名单",
		channelChatGroupsTitle: "单群覆盖规则",
		channelChatGroupsDescription: "按群组 ID 单独启停监听或覆盖渠道默认触发策略；选择「沿用渠道默认」即跟随上方渠道配置。",
		channelChatGroupAdd: "添加群组规则",
		channelChatGroupsEmpty: "暂未配置单群覆盖规则",
		channelChatGroupsEmptyAllowlistWarning: "当前为「仅监听下方白名单群」模式且列表为空，添加并启用群组前不会监听任何群聊。",
		channelChatGroupIdLabel: "群组 ID",
		channelChatGroupIdPlaceholderFeishu: "例如 oc_xxxxxxxxxxxxxxxx",
		channelChatGroupIdPlaceholderQq: "例如 group_openid",
		channelChatGroupNameLabel: "备注名称（可选）",
		channelChatGroupNamePlaceholder: "例如 研发协作群",
		channelChatGroupEnabled: "启用监听",
		channelChatGroupRemove: "移除",
		channelChatGroupInherit: "沿用渠道默认",
		channelChatGroupOverrideOn: "开启",
		channelChatGroupOverrideOff: "关闭",
		channelChatGroupDefaultProject: "默认归属项目",
		channelChatGroupProjectUnbound: "不绑定（由主编排判断）",
		channelChatGroupObserverTitle: "群级旁听语义规则",
		channelChatGroupObserverInheritHint: "留空沿用渠道默认",
		channelChatGroupObserverCustomized: "已定制",
		channelChatGroupObserverHelp: "留空则继承上方渠道级旁听规则；填写后将与渠道规则合并生效。",
		channelChatGroupObserverInstructionsPlaceholder: "补充本群专属旁听判断说明（留空沿用渠道默认）",
		channelChatGroupInvalid: "请为每条群组规则填写唯一且非空的群组 ID，并确保自定义阈值与群级旁听说明在允许范围内。",
		settingChatTriggersTitle: "Chat 渠道触发配置",
		settingChatTriggersDescription: "快速调整飞书与 QQ 渠道的触发方式与被动建单策略；凭据、黑白名单、缓冲阈值与单群覆盖请进入渠道设置。",
		settingChatOpenChannel: "渠道设置",
		settingChatUpdateFailed: "更新渠道触发设置失败：{error}",
		askPendingTitle: "待答问题",
		askAnswerTopicTitle: "回答待答问题",
		askInputLabel: "答复内容",
		askSubmit: "提交答复",
		askOpenTopic: "打开话题",
		askLoadFailed: "待答问题加载失败",
		askSubmitFailed: "答复提交失败，问题可能已处理",
		askApprovalBadge: "建单确认",
		askApproveButton: "允许建单",
		askRejectButton: "忽略",
		chatTitle: "群聊与旁听",
		chatDescription: "查看飞书与 QQ 群聊消息记录、实时旁听进度、评估历史，并和主编排协同维护关注与忽略主题。",
		chatBudgetLabel: "小时预算",
		chatBudgetUnlimited: "已用 {used} · 不限",
		chatBudgetUsage: "{used} / {limit} 次/时",
		chatFilterAllChannels: "全部渠道",
		chatScopeGroupOnly: "仅群聊",
		chatScopeAll: "含私聊",
		chatSearchRoomsPlaceholder: "搜索群名、ID 或消息预览",
		chatRoomsLoading: "正在加载群聊列表…",
		chatRoomsLoadFailed: "加载群聊列表失败：{error}",
		chatRoomsEmpty: "暂无群聊记录",
		chatRoomsEmptyDescription: "绑定并启用飞书或 QQ 机器人后，收到的群聊消息与旁听动态会自动出现在这里。",
		chatOpenChannels: "前往渠道配置",
		chatSelectRoomEmpty: "请选择一个群聊",
		chatSelectRoomDescription: "从左侧列表选择群聊查看完整消息记录、旁听历史和主题规则。",
		chatRoomCount: "{count} 个会话",
		chatRoomScopeDirect: "私聊",
		chatRoomScopeGroup: "群聊",
		chatRoomUnlistened: "未监听",
		chatPhaseEvaluating: "旁听中",
		chatPhaseBuffered: "缓冲 {count} 条",
		chatPhaseCooldown: "冷却中",
		chatPhaseIdle: "待命中",
		chatPhaseDisabled: "旁听未开",
		chatSubTabMessages: "消息流",
		chatSubTabObserver: "旁听历史",
		chatSubTabRules: "旁听规则",
		chatObserveNow: "立即旁听",
		chatObservingNow: "旁听中…",
		chatObserveTriggered: "已提炼出新提案并投递给主编排。",
		chatObserveIgnored: "旁听完成：判定为闲聊，已静默折叠（{reason}）。",
		chatObserveSuppressed: "旁听完成但被防打扰策略抑制：{reason}。",
		chatObserveEmptyBuffer: "当前没有待评估的新缓冲消息。",
		chatObserveFailed: "手动触发旁听失败：{error}",
		chatDetailLoading: "正在载入群聊详情…",
		chatDetailLoadFailed: "加载群聊详情失败：{error}",
		chatBackToList: "返回群列表",
		chatStatPhase: "旁听状态",
		chatStatBuffered: "待评估缓冲",
		chatStatBudget: "跨群小时预算",
		chatStatCooldown: "发言冷却",
		chatStatNextEvaluate: "预计下次评估：{time}",
		chatStatCooldownUntil: "冷却至 {time}",
		chatStatNoCooldown: "无冷却",
		chatStatMessagesCount: "{count} 条",
		chatSearchMessagesPlaceholder: "搜索消息正文、发送者或摘要",
		chatShowDismissed: "显示已忽略闲聊（{count}）",
		chatStatusAll: "全部",
		chatStatusBuffered: "缓冲中",
		chatStatusNotified: "已提炼提案",
		chatStatusDismissed: "已忽略闲聊",
		chatStatusDirect: "直接 @ / 私聊",
		chatStatusFollowed: "跟进中",
		chatStatusBot: "机器人回复",
		chatStatusArchived: "已归档",
		chatMessagesSummary: "显示 {visible} / 共 {total} 条消息",
		chatMessagesEmpty: "暂无匹配消息",
		chatMessagesEmptyDescription: "调整筛选条件或等待群内产生新消息。",
		chatMessageImageCount: "图片附件 × {count}",
		chatMessageDismissedReason: "旁听跳过：{reason}",
		chatMessageProposalTitle: "提炼提案：{title}",
		chatOpenTriggerThread: "查看话题",
		chatRunsTitle: "旁听评估历史",
		chatRunsSummary: "最近 {count} 次评估",
		chatRunsEmpty: "还没有旁听评估记录",
		chatRunsEmptyDescription: "当群聊积累达到消息数或静默防抖阈值，或点击「立即旁听」后，每次评估结论会记录在这里。",
		chatRunOutcomeNotify: "已提炼提案",
		chatRunOutcomeIgnore: "忽略闲聊",
		chatRunOutcomeSuppressed: "已抑制",
		chatRunOutcomeError: "评估失败",
		chatRunUrgencyUrgent: "紧急",
		chatRunUrgencyNormal: "常规",
		chatRunTriggerCount: "达到条数阈值",
		chatRunTriggerInterval: "达到间隔阈值",
		chatRunTriggerForceCount: "高频强触（条数）",
		chatRunTriggerForceWait: "高频强触（等待）",
		chatRunTriggerManual: "手动立即旁听",
		chatRunMessagesCount: "{count} 条消息",
		chatRunSuppressionCooldown: "处于发言冷却期",
		chatRunSuppressionPending: "该群已有待确认建单",
		chatRunSuppressionDuplicate: "与待确认建单重复",
		chatRunSuppressionBudget: "已达跨群每小时预算上限",
		chatRunSuppressionSuperseded: "已被直接 @bot 接管",
		chatRulesEffectiveTitle: "本群当前生效规则",
		chatRulesEffectiveDescription: "由渠道全局规则与本群专属规则合并生效；主编排也可在日常调度中自主调优。",
		chatRulesInheritedTag: "全局",
		chatRulesGroupOwnTag: "本群",
		chatRulesEmptyList: "未设置",
		chatRulesGroupSectionTitle: "本群专属主题与指令",
		chatRulesGroupSectionDescription: "仅作用于当前群聊，留空则沿用渠道全局规则。",
		chatRulesChannelSectionTitle: "编辑渠道全局主题（{channel}）",
		chatRulesChannelSectionDescription: "作用于该渠道所有群聊的默认关注/忽略主题与补充指令。",
		chatRulesReasonLabel: "变更说明（可选）",
		chatRulesReasonPlaceholder: "例如：近期集中排查支付超时，忽略团建闲聊",
		chatRulesSaveGroup: "保存本群规则",
		chatRulesSaveChannel: "保存渠道全局规则",
		chatRulesSaving: "正在保存…",
		chatRulesSaved: "旁听规则已更新",
		chatRulesSaveFailed: "保存旁听规则失败：{error}",
		chatRulesChangesTitle: "规则变更记录",
		chatRulesChangesEmpty: "暂无规则变更记录",
		chatRulesActorMain: "主编排",
		chatRulesActorHuman: "人工",
		chatRulesScopeChannel: "渠道全局",
		chatRulesScopeGroup: "本群",
		chatRulesPolicyHint: "阈值：{count} 条 / {interval} 秒 · 静默 {quiet} 秒 · 强触 {forceCount} 条 / {forceWait} 秒 · 冷却 {cooldown} 秒",
		sessionRoleMain: "主编排",
		sessionRoleMainHint: "Supermesh 主编排会话，负责跨项目分诊与人工沟通。",
		sessionRoleProject: "项目编排",
		sessionRoleProjectHint: "Supermesh 项目编排会话，负责当前仓库的任务派工与进度跟进。",
		sessionRoleSupervisor: "临时协调者",
		sessionRoleSupervisorHint: "Supermesh 临时协调会话，负责跨项目多任务联合推进。",
		sessionRoleWorker: "执行会话",
		sessionRoleWorkerHint: "Supermesh 自动派工的 Worker 执行会话，由项目编排调度管理。"
	},
	en: {
		panel: "Supermesh",
		title: "Supermesh",
		desc: "Multi-channel collaboration and task orchestration",
		openMainSession: "Open main session",
		openProjectSession: "Open project session",
		openProjectSessionLoading: "Loading projects…",
		openProjectSessionEmpty: "No projects yet",
		openProjectSessionFailed: "Failed to open project session",
		inboxPush: "Inbox push",
		inboxPushFailed: "Could not save the Inbox push switch. Try again.",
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
		tabChats: "Chats",
		tabChannels: "Channels",
		tabSettings: "Settings",
		settingDescription: "Manage administrators, project scope, agents, and runtime limits.",
		settingNavigation: "Settings categories",
		settingGeneral: "General",
		settingChat: "Chat settings",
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
		settingAgentsObserver: "Group observer",
		settingAgentsObserverDesc: "Filters passive group chatter into proposals; falls back to main/default model at minimum reasoning effort",
		settingAgentsObserverInherited: "Fallback",
		settingAgentsObserverReset: "Use fallback",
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
		modelTriggerUnset: "Not set (uses DSH default)",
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
		channelQqDescription: "Receive group and direct messages via QQ Bot to collaborate on tasks.",
		channelWechatDescription: "Connect personal WeChat via ClawBot (iLink) QR login for private direct messaging.",
		channelLoading: "Loading channel configuration…",
		channelLoadFailed: "Failed to load channels: {error}",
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
		overviewDeliveryTitle: "Blocked deliveries",
		overviewDeliveryHint: "Open the trigger and land on the failed delivery",
		overviewDeliveryOpen: "Open trigger",
		overviewDeliveryFallback: "Untitled trigger",
		overviewDeliveryFailed: "Delivery failed",
		overviewDeliveryTargetCount: "{count} targets blocked",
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
		triggerThreadSource: "Topic",
		triggerKindPassiveBatch: "Group observer",
		copyIdentifier: "Copy",
		copiedIdentifier: "Copied",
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
		triggerQq: "QQ",
		triggerWechat: "WeChat",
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
		presetCordisDescription: "Customize DSH through conversation. Let the agent write plugins that add features or UI, or combine tools and prompts to create your own mode.",
		channelFeishuAvailability: "Connects via official Feishu WebSocket long connection for DMs, group threads, interactive approval cards, and local image attachments without a public webhook URL.",
		channelQqAvailability: "Connects via official QQ Bot WebSocket long connection with QR code binding, inline approval buttons, and quote-reply confirmation.",
		channelFeishuEnvironment: "Feishu App ID and App Secret are stored in the host credential service and are never echoed to the browser or written to plain config files.",
		channelQqEnvironment: "QQ Bot credentials are stored in the host credential service and establish a long connection automatically after QR binding or manual save.",
		channelChatConnectionTitle: "Connection & credentials",
		channelChatConnectionDescription: "Monitor live WebSocket status and configure your bot App ID and App Secret.",
		channelChatOnboardingTitle: "Connect & configure credentials",
		channelChatOnboardingDescription: "Bind or enter bot credentials first; trigger modes, access control, and per-group rules unlock once connected.",
		channelChatBindMethod: "Connection method",
		channelChatMethodQr: "Quick QR binding (Recommended)",
		channelChatMethodManual: "Manual credentials",
		channelQqSetupSteps: "1. Click below and scan with mobile QQ to create or bind a bot automatically;\n2. Once bound, credentials save and WebSocket connects automatically, unlocking trigger settings;\n3. Add the bot to a QQ group to start testing (for manual mode, copy App ID and App Secret from the QQ Open Platform).",
		channelFeishuSetupSteps: "1. Create an enterprise app in Feishu Open Platform and enable the Bot capability;\n2. Under Events & Callbacks, choose WebSocket long connection and subscribe to im.message.receive_v1 and card callbacks;\n3. Paste App ID and App Secret below and click Save & connect.",
		channelChatSaveAndConnect: "Save & connect",
		channelChatUpdateCredentials: "Update credentials / Rebind",
		channelChatHideCredentials: "Hide credentials",
		channelChatStatusConnected: "Connected",
		channelChatStatusConnecting: "Connecting…",
		channelChatStatusDisconnected: "Disconnected",
		channelChatStatusError: "Connection error",
		channelChatConnectionErrorDetail: "Connection error: {error}",
		channelChatBotIdentity: "Bot account: {name}",
		channelChatEnableSwitch: "Enable channel listener",
		channelChatEnableSwitchHelp: "Automatically maintain the platform long connection and receive messages when enabled.",
		channelChatAppId: "App ID",
		channelChatAppSecret: "App Secret",
		channelChatSecretPlaceholder: "Enter bot App Secret",
		channelChatSecretSavedPlaceholder: "Saved; leave empty to keep current secret",
		channelChatCredentialHelp: "Once credentials are saved, you can update trigger policies, access lists, or group rules without re-entering App Secret.",
		channelChatCredentialBothRequired: "Provide both a valid App ID and App Secret when setting credentials.",
		channelChatSaveCredentials: "Save credentials",
		channelChatClearCredentials: "Clear credentials",
		channelChatAuthRejected: "Credential verification failed. Check your App ID and App Secret.",
		channelQqQrSectionTitle: "Quick QR code binding",
		channelQqQrSectionHelp: "Scan with mobile QQ to create or bind a QQ Bot, save credentials automatically, and connect.",
		channelQqQrBind: "Scan QR to bind QQ Bot",
		channelQqQrGenerating: "Generating QR code…",
		channelQqQrScanHint: "Scan the QR code with mobile QQ to bind the bot",
		channelQqQrAlt: "QQ Bot binding QR code",
		channelQqQrRefresh: "Refresh QR code",
		channelQqQrCancel: "Cancel",
		channelQqQrSucceeded: "QR binding succeeded. Connected bot {name}.",
		channelQqQrSucceededGeneric: "QR binding succeeded and credentials saved.",
		channelQqQrExpired: "QR code expired. Click Refresh QR code to generate a new one.",
		channelQqQrFailed: "QR binding failed: {error}",
		channelWechatAvailability: "Private WeChat DM channel (ClawBot / iLink protocol): personal direct chat only — no allowlist/denylist or group rules required. Replies use a 24-hour message window, proactive pushes are rate-limited, and the host must stay online.",
		channelWechatEnvironment: "The WeChat bot token is stored in the host credentials service and never written to the database or plain config. Poll cursor and 24-hour context tokens persist in the local plugin state directory, and encrypted media attachments are decrypted to the local upload directory.",
		channelWechatSetupSteps: "1. Click \"Sign in with WeChat QR\" below to generate an official iLink login QR code;\n2. Scan and confirm in mobile WeChat to save credentials and start long-polling automatically;\n3. Message the bot directly in WeChat to trigger tasks and receive replies (rescan here if the session expires).",
		channelWechatQrSectionTitle: "WeChat QR login",
		channelWechatQrSectionHelp: "Scan with mobile WeChat to sign in to your private ClawBot direct channel — no manual API keys required.",
		channelWechatOnboardingTitle: "Connect WeChat",
		channelWechatOnboardingDescription: "Confirm on your phone to save the session and start private DM long-polling automatically — no API keys or access lists required.",
		channelWechatConnectionTitle: "Connection & session",
		channelWechatConnectionDescription: "Monitor live WeChat long-polling status, or rescan the QR code whenever the session expires.",
		channelWechatQrBind: "Sign in with WeChat QR",
		channelWechatQrRelogin: "Rescan QR to sign in",
		channelWechatQrGenerating: "Generating WeChat QR code…",
		channelWechatQrScanHint: "Scan the QR code with mobile WeChat to sign in",
		channelWechatQrScannedHint: "Scanned — confirm login on your phone in WeChat",
		channelWechatQrAlt: "WeChat ClawBot login QR code",
		channelWechatQrSucceeded: "WeChat login succeeded. Connected {name}.",
		channelWechatQrSucceededGeneric: "WeChat login succeeded and long-polling started.",
		channelWechatQrFailed: "WeChat QR login failed: {error}",
		channelWechatEnableSwitchHelp: "Maintain the WeChat long-poll connection and handle all private direct messages automatically.",
		channelWechatPrivateBadge: "Private DM",
		channelWechatLimitsTitle: "Channel notes",
		channelWechatLimitsBody: "· Personal direct chat only; does not join groups or require allowlist/denylist rules.\n· Replies require a user message within the last 24 hours; frequent proactive pushes may hit rate limits (ret=-2).\n· The host must remain online; if the session expires (ret=-14), click \"Rescan QR to sign in\" to restore without redelivering processed messages.",
		channelChatTriggerTitle: "Trigger modes",
		channelChatTriggerDescription: "Configure direct mentions/DMs, passive group batching thresholds, and passive ticket creation policy.",
		channelChatDirectEnabled: "Direct @mention or DM trigger",
		channelChatDirectEnabledHelp: "Immediately handle direct messages and explicit @bot mentions in groups.",
		channelChatPublicGroupChat: "Allow all group members to @ chat (admins only for work)",
		channelChatGroupPublicGroupChat: "Public @ chat",
		channelChatPublicGroupChatHelp: "When enabled, non-denied group members can @bot for casual chat and Q&A, but cannot dispatch tickets, approve actions, or DM; when disabled, only admins can @bot.",
		channelChatPersona: "Chat persona & tone (optional)",
		channelChatPersonaPlaceholder: "Leave empty for the default natural group-mate style (short casual plain text, no Markdown); or describe a custom persona and tone",
		channelChatPersonaHelp: "Applies to instant messaging replies only and does not affect GitHub / GitLab code reviews (up to 2000 chars).",
		channelChatPersonaInvalid: "Chat persona must be 2000 characters or fewer.",
		channelChatPassiveEnabled: "Passive group auto-trigger",
		channelChatPassiveEnabledHelp: "Buffer non-@bot human group messages and flush a batched trigger when time or count threshold is reached (never triggers when empty).",
		channelChatPassiveInterval: "Interval threshold",
		channelChatPassiveIntervalHelp: "Seconds after the first buffered message before flushing; set 0 to disable time threshold (0–86400s).",
		channelChatPassiveCount: "Message count threshold",
		channelChatPassiveCountHelp: "Buffered group message count before flushing; set 0 to disable count threshold (0–1000).",
		channelChatMessagesUnit: "msgs",
		channelChatTicketPolicy: "Passive ticket creation policy",
		channelChatTicketPolicyHelp: "Whether human approval is required before creating a ticket from passive group messages.",
		channelChatPolicyRequireApproval: "Require human approval (default)",
		channelChatPolicyRequireApprovalDesc: "Send confirmation to both the group chat and Web pending queue before creating a ticket",
		channelChatPolicyAutoCreate: "Allow automatic ticket creation",
		channelChatPolicyAutoCreateDesc: "Create tickets automatically without manual confirmation when actionable work is identified",
		channelChatThresholdInvalid: "Enter whole numbers within range (interval 0–86400s, message count 0–1000).",
		channelChatObserverTitle: "Independent observer & anti-interruption",
		channelChatObserverDescription: "Filter chitchat with stateless observer calls and combine trailing quiet debounce, speak cooldowns, and hourly budgets to avoid interrupting group conversations.",
		channelChatObserverEnabled: "Enable independent observer filter",
		channelChatObserverEnabledHelp: "Run a stateless semantic pre-filter before waking the main orchestrator; pure chitchat only advances the watermark without waking agents.",
		channelChatObserverQuietSeconds: "Trailing quiet debounce",
		channelChatObserverQuietSecondsHelp: "Seconds of silence required after the latest message once passive thresholds are met so mid-sentence bursts are not split (0–3600s).",
		channelChatObserverForceCount: "High-load force message count",
		channelChatObserverForceCountHelp: "Force an immediate flush when buffered messages reach this count during continuous bursts; set 0 to disable (0–1000).",
		channelChatObserverForceWait: "High-load max wait",
		channelChatObserverForceWaitHelp: "Maximum wait from the first buffered message when continuous activity prevents quiet silence; set 0 to disable (0–86400s).",
		channelChatObserverCooldown: "Proactive speak cooldown",
		channelChatObserverCooldownHelp: "Normal cooldown after delivering a passive proposal in the same group (0–86400s); pure chitchat never triggers cooldown, and urgent issues penetrate cooldown immediately.",
		channelChatObserverBudget: "Cross-group hourly observer budget",
		channelChatObserverBudgetHelp: "Maximum observer model calls per hour across all groups on this channel; set 0 for unlimited (0–1000).",
		channelChatObserverCallsUnit: "calls/hr",
		channelChatObserverInstructions: "Observer instructions",
		channelChatObserverInstructionsPlaceholder: "e.g. Report production errors, CI failures, and release blockers; ignore casual banter and lunch chatter",
		channelChatObserverInstructionsHelp: "Custom guidance for identifying actionable items (up to 2000 chars). The main orchestrator can also refine semantic criteria dynamically, while credentials, access lists, switches, and approval rules stay strictly human-controlled.",
		channelChatObserverFocusTopics: "Focus topics",
		channelChatObserverFocusTopicsHelp: "Discussions matching these topics or phrases are prioritized as actionable (supports spaces; press Enter or comma to add, up to 50).",
		channelChatObserverIgnoreTopics: "Ignore topics",
		channelChatObserverIgnoreTopicsHelp: "Discussions matching these topics are dismissed as chitchat and folded in history (supports spaces; press Enter or comma to add, up to 50).",
		channelChatObserverTopicAdd: "Add topic",
		channelChatObserverTopicPlaceholder: "Topic phrase, press Enter",
		channelChatObserverTopicInvalid: "Each topic must be 1–100 characters (up to 50 topics).",
		channelChatObserverInvalid: "Enter valid observer parameters (quiet debounce 0–3600s, force count 0–1000, force wait & cooldown 0–86400s, hourly budget 0–1000, instructions up to 2000 chars).",
		channelChatAccessTitle: "Access control & group scope",
		channelChatAccessDescription: "Control listened group scope and admin/denylist permissions (denylist takes highest priority; only admins can DM, dispatch work, or approve).",
		channelChatGroupListenMode: "Group listen scope",
		channelChatGroupListenAll: "All joined groups",
		channelChatGroupListenAllowlist: "Allowlisted groups only",
		channelChatGroupListenAllHelp: "Listen to all groups the bot joins; disable specific groups or override policies below.",
		channelChatGroupListenAllowlistHelp: "Only listen to groups listed and enabled below; ignore all other group chats.",
		channelChatAllowUsers: "Admin allowlist (empty grants no work permissions)",
		channelChatAllowUsersHelp: "Only listed user IDs or users bound to global administrators can DM, create/dispatch tickets, or approve requests; other group members can only chat when public group chat is enabled.",
		channelChatDenyUsers: "User denylist (highest priority)",
		channelChatDenyUsersHelp: "Takes precedence over allowlist; messages and approvals from listed user IDs or bound account names are dropped immediately.",
		channelChatUserPlaceholder: "User ID or account name, press Enter",
		channelChatUserInvalid: "Enter valid user IDs or account names without spaces or commas (up to 200).",
		channelChatPickMember: "Pick member",
		channelChatMemberPickerEmpty: "No recent members yet (members appear after messaging in groups or DMs)",
		channelChatMemberDirect: "Direct message",
		channelChatMemberDropped: "Recently blocked",
		channelChatMemberBoundTag: "{count} linked IDs",
		channelChatMemberBoundTo: "Bound: {account}",
		channelChatBindingsTitle: "Member account bindings (cross-group identity)",
		channelChatBindingsHelp: "Bind multiple per-group openids or user IDs to one stable account name so allowlist, denylist, and approvals work across all groups.",
		channelChatBindingAdd: "Add binding",
		channelChatBindingsEmpty: "No account bindings configured",
		channelChatBindingAccountLabel: "Account name",
		channelChatBindingAccountPlaceholder: "e.g. Hairyf",
		channelChatBindingIdsLabel: "Linked platform user IDs",
		channelChatBindingIdPlaceholder: "Enter openid / user ID, press Enter",
		channelChatBindingRemove: "Remove",
		channelChatBindingInvalid: "Each binding needs a unique account name (no spaces or commas) and at least one unique platform user ID.",
		channelChatLastDropDenied: "Last dropped: user {actor} matched denylist ({time}).",
		channelChatLastDropNotAllowed: "Last dropped: user {actor} is not in allowlist ({time}).",
		channelChatLastDropGeneric: "Last dropped: {actor} ({reason}, {time}).",
		channelChatLastDropAddAllow: "Add to allowlist",
		channelChatGroupsTitle: "Per-group overrides",
		channelChatGroupsDescription: "Enable/disable listening or override trigger policies for specific group IDs; unset fields inherit channel defaults.",
		channelChatGroupAdd: "Add group rule",
		channelChatGroupsEmpty: "No per-group overrides configured",
		channelChatGroupsEmptyAllowlistWarning: "Allowlist mode is active with no groups configured; no group messages will be listened to until you add and enable a group.",
		channelChatGroupIdLabel: "Group ID",
		channelChatGroupIdPlaceholderFeishu: "e.g. oc_xxxxxxxxxxxxxxxx",
		channelChatGroupIdPlaceholderQq: "e.g. group_openid",
		channelChatGroupNameLabel: "Label (optional)",
		channelChatGroupNamePlaceholder: "e.g. Engineering chat",
		channelChatGroupEnabled: "Listen",
		channelChatGroupRemove: "Remove",
		channelChatGroupInherit: "Inherit channel default",
		channelChatGroupOverrideOn: "Enabled",
		channelChatGroupOverrideOff: "Disabled",
		channelChatGroupDefaultProject: "Default project",
		channelChatGroupProjectUnbound: "Unbound (triaged by main orchestrator)",
		channelChatGroupObserverTitle: "Group observer criteria",
		channelChatGroupObserverInheritHint: "Empty inherits channel default",
		channelChatGroupObserverCustomized: "Customized",
		channelChatGroupObserverHelp: "Leave empty to inherit channel-level observer criteria; custom entries merge with channel defaults.",
		channelChatGroupObserverInstructionsPlaceholder: "Group-specific observer guidance (leave empty to inherit channel default)",
		channelChatGroupInvalid: "Provide a unique non-empty group ID for each rule and keep custom thresholds and observer guidance within range.",
		settingChatTriggersTitle: "Chat channel triggers",
		settingChatTriggersDescription: "Quickly toggle trigger modes and passive ticket policies for Feishu and QQ; open channel settings for credentials, access lists, thresholds, and group overrides.",
		settingChatOpenChannel: "Channel settings",
		settingChatUpdateFailed: "Failed to update channel trigger settings: {error}",
		askPendingTitle: "Pending questions",
		askAnswerTopicTitle: "Answer pending question",
		askInputLabel: "Answer",
		askSubmit: "Submit answer",
		askOpenTopic: "Open topic",
		askLoadFailed: "Failed to load pending questions",
		askSubmitFailed: "Could not submit answer; it may have already been handled",
		askApprovalBadge: "Ticket approval",
		askApproveButton: "Approve ticket",
		askRejectButton: "Ignore",
		chatTitle: "Group chats & observer",
		chatDescription: "Inspect all Feishu and QQ chat messages, live observer progress, evaluation history, and co-edit focus/ignore topics with the main orchestrator.",
		chatBudgetLabel: "Hourly budget",
		chatBudgetUnlimited: "{used} used · Unlimited",
		chatBudgetUsage: "{used} / {limit} /hr",
		chatFilterAllChannels: "All channels",
		chatScopeGroupOnly: "Groups only",
		chatScopeAll: "Include DMs",
		chatSearchRoomsPlaceholder: "Search group name, ID, or message preview",
		chatRoomsLoading: "Loading chat rooms…",
		chatRoomsLoadFailed: "Failed to load chat rooms: {error}",
		chatRoomsEmpty: "No chat records yet",
		chatRoomsEmptyDescription: "Once Feishu or QQ bot is connected, incoming group messages and observer runs will appear here.",
		chatOpenChannels: "Open channel settings",
		chatSelectRoomEmpty: "Select a chat room",
		chatSelectRoomDescription: "Choose a chat from the list to inspect messages, observer history, and filtering rules.",
		chatRoomCount: "{count} chats",
		chatRoomScopeDirect: "DM",
		chatRoomScopeGroup: "Group",
		chatRoomUnlistened: "Not listened",
		chatPhaseEvaluating: "Observing",
		chatPhaseBuffered: "{count} buffered",
		chatPhaseCooldown: "Cooldown",
		chatPhaseIdle: "Idle",
		chatPhaseDisabled: "Observer off",
		chatSubTabMessages: "Messages",
		chatSubTabObserver: "Observer history",
		chatSubTabRules: "Observer rules",
		chatObserveNow: "Observe now",
		chatObservingNow: "Observing…",
		chatObserveTriggered: "New proposal extracted and queued for main orchestrator.",
		chatObserveIgnored: "Observer completed: dismissed as chitchat ({reason}).",
		chatObserveSuppressed: "Observer completed but suppressed by anti-interruption policy: {reason}.",
		chatObserveEmptyBuffer: "No buffered messages waiting for evaluation.",
		chatObserveFailed: "Failed to trigger observer: {error}",
		chatDetailLoading: "Loading chat details…",
		chatDetailLoadFailed: "Failed to load chat details: {error}",
		chatBackToList: "Back to chats",
		chatStatPhase: "Observer status",
		chatStatBuffered: "Buffered messages",
		chatStatBudget: "Cross-group hourly budget",
		chatStatCooldown: "Speak cooldown",
		chatStatNextEvaluate: "Next evaluation: {time}",
		chatStatCooldownUntil: "Until {time}",
		chatStatNoCooldown: "Ready",
		chatStatMessagesCount: "{count} msgs",
		chatSearchMessagesPlaceholder: "Search message text, sender, or summary",
		chatShowDismissed: "Show dismissed chitchat ({count})",
		chatStatusAll: "All",
		chatStatusBuffered: "Buffered",
		chatStatusNotified: "Proposal",
		chatStatusDismissed: "Dismissed",
		chatStatusDirect: "Direct / @bot",
		chatStatusFollowed: "Followed",
		chatStatusBot: "Bot reply",
		chatStatusArchived: "Archived",
		chatMessagesSummary: "Showing {visible} of {total} messages",
		chatMessagesEmpty: "No matching messages",
		chatMessagesEmptyDescription: "Adjust your filters or wait for new chat activity.",
		chatMessageImageCount: "{count} image(s)",
		chatMessageDismissedReason: "Skipped by observer: {reason}",
		chatMessageProposalTitle: "Proposal: {title}",
		chatOpenTriggerThread: "Open thread",
		chatRunsTitle: "Observer evaluation history",
		chatRunsSummary: "{count} recent runs",
		chatRunsEmpty: "No observer runs yet",
		chatRunsEmptyDescription: "Evaluations appear here once buffered messages reach trigger thresholds or after clicking Observe now.",
		chatRunOutcomeNotify: "Proposal sent",
		chatRunOutcomeIgnore: "Ignored",
		chatRunOutcomeSuppressed: "Suppressed",
		chatRunOutcomeError: "Failed",
		chatRunUrgencyUrgent: "Urgent",
		chatRunUrgencyNormal: "Normal",
		chatRunTriggerCount: "Message threshold",
		chatRunTriggerInterval: "Interval threshold",
		chatRunTriggerForceCount: "Force count",
		chatRunTriggerForceWait: "Force wait",
		chatRunTriggerManual: "Manual observe",
		chatRunMessagesCount: "{count} msgs",
		chatRunSuppressionCooldown: "Speak cooldown active",
		chatRunSuppressionPending: "Pending approval exists",
		chatRunSuppressionDuplicate: "Duplicate pending approval",
		chatRunSuppressionBudget: "Hourly budget exhausted",
		chatRunSuppressionSuperseded: "Superseded by direct @bot",
		chatRulesEffectiveTitle: "Effective rules for this group",
		chatRulesEffectiveDescription: "Merged from channel defaults and group overrides; the main orchestrator can also tune these autonomously.",
		chatRulesInheritedTag: "Global",
		chatRulesGroupOwnTag: "Group",
		chatRulesEmptyList: "None",
		chatRulesGroupSectionTitle: "Group-specific topics & instructions",
		chatRulesGroupSectionDescription: "Applies only to this group; leave empty to inherit channel defaults.",
		chatRulesChannelSectionTitle: "Edit channel global topics ({channel})",
		chatRulesChannelSectionDescription: "Default focus/ignore topics and instructions shared across groups in this channel.",
		chatRulesReasonLabel: "Change note (optional)",
		chatRulesReasonPlaceholder: "e.g. Track payment timeout issues and ignore lunch chatter",
		chatRulesSaveGroup: "Save group rules",
		chatRulesSaveChannel: "Save channel rules",
		chatRulesSaving: "Saving…",
		chatRulesSaved: "Observer rules updated",
		chatRulesSaveFailed: "Failed to save observer rules: {error}",
		chatRulesChangesTitle: "Rule change log",
		chatRulesChangesEmpty: "No rule changes recorded yet",
		chatRulesActorMain: "Main orchestrator",
		chatRulesActorHuman: "Human",
		chatRulesScopeChannel: "Channel global",
		chatRulesScopeGroup: "Group",
		chatRulesPolicyHint: "Thresholds: {count} msgs / {interval}s · Quiet {quiet}s · Force {forceCount} msgs / {forceWait}s · Cooldown {cooldown}s",
		sessionRoleMain: "Main orchestrator",
		sessionRoleMainHint: "Supermesh main orchestrator session for cross-project triage and communication.",
		sessionRoleProject: "Project orchestrator",
		sessionRoleProjectHint: "Supermesh project orchestrator session for repository task dispatch and tracking.",
		sessionRoleSupervisor: "Supervisor",
		sessionRoleSupervisorHint: "Supermesh supervisor session for cross-project multi-ticket coordination.",
		sessionRoleWorker: "Worker",
		sessionRoleWorkerHint: "Auto-dispatched Supermesh worker session managed by project orchestration."
	}
};
// ../trigger-highlight-ui-followup/node_modules/.pnpm/react-if-lite@0.1.0_react@18.3.1/node_modules/react-if-lite/dist/index.mjs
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
function Switch$8(props) {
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
// src/client/pages/channel/detail/components/chat-groups.tsx
const MAX_CHAT_INTERVAL_SECONDS = 86400;
const MAX_CHAT_MESSAGE_COUNT = 1e3;
const MAX_OBSERVER_QUIET_SECONDS = 3600;
const MAX_OBSERVER_FORCE_MESSAGE_COUNT = 1e3;
const MAX_OBSERVER_FORCE_WAIT_SECONDS = 86400;
const MAX_OBSERVER_COOLDOWN_SECONDS = 86400;
const MAX_OBSERVER_HOURLY_BUDGET = 1e3;
const MAX_OBSERVER_INSTRUCTIONS_LENGTH = 2e3;
const MAX_CHAT_PERSONA_LENGTH = 2e3;
function isTopicListValid(items) {
	const normalized = items.map((item) => item.trim()).filter(Boolean);
	return normalized.length <= 50 && normalized.every((item) => item.length > 0 && item.length <= 100);
}
let draftCounter = 0;
function nextRowKey() {
	draftCounter += 1;
	return `group-${draftCounter}`;
}
function toGroupDrafts(groups) {
	return groups.map((group, index) => ({
		key: `saved-${index}-${group.chatId}`,
		chatId: group.chatId,
		name: group.name ?? "",
		enabled: group.enabled !== false,
		directEnabled: group.directEnabled === void 0 ? "inherit" : group.directEnabled ? "on" : "off",
		publicGroupChatEnabled: group.publicGroupChatEnabled === void 0 ? "inherit" : group.publicGroupChatEnabled ? "on" : "off",
		passiveGroupEnabled: group.passiveGroupEnabled === void 0 ? "inherit" : group.passiveGroupEnabled ? "on" : "off",
		passiveIntervalSeconds: group.passiveIntervalSeconds !== void 0 ? String(group.passiveIntervalSeconds) : "",
		passiveMessageCount: group.passiveMessageCount !== void 0 ? String(group.passiveMessageCount) : "",
		passiveTicketPolicy: group.passiveTicketPolicy ?? "inherit",
		defaultProjectId: group.defaultProjectId ?? "",
		observerInstructions: group.observerCriteria?.instructions ?? "",
		observerFocusTopics: [...group.observerCriteria?.focusTopics ?? []],
		observerIgnoreTopics: [...group.observerCriteria?.ignoreTopics ?? []]
	}));
}
function isOptionalWholeNumberInRange(raw, max) {
	const trimmed = raw.trim();
	if (!trimmed) return true;
	if (!/^\d+$/.test(trimmed)) return false;
	const value = Number(trimmed);
	return Number.isInteger(value) && value >= 0 && value <= max;
}
function isGroupDraftValid(row) {
	const chatId = row.chatId.trim();
	if (!chatId || /\s/.test(chatId) || chatId.length > 256) return false;
	if (row.defaultProjectId.trim().length > 256) return false;
	if (row.observerInstructions.trim().length > 2e3) return false;
	if (!isTopicListValid(row.observerFocusTopics) || !isTopicListValid(row.observerIgnoreTopics)) return false;
	return isOptionalWholeNumberInRange(row.passiveIntervalSeconds, 86400) && isOptionalWholeNumberInRange(row.passiveMessageCount, 1e3);
}
function areGroupDraftsValid(rows) {
	const seen = /* @__PURE__ */ new Set();
	for (const row of rows) {
		if (!isGroupDraftValid(row)) return false;
		const id = row.chatId.trim();
		if (seen.has(id)) return false;
		seen.add(id);
	}
	return true;
}
function fromGroupDrafts(rows) {
	return rows.map((row) => {
		const out = {
			chatId: row.chatId.trim(),
			enabled: row.enabled
		};
		if (row.name.trim()) out.name = row.name.trim();
		if (row.directEnabled !== "inherit") out.directEnabled = row.directEnabled === "on";
		if (row.publicGroupChatEnabled !== "inherit") out.publicGroupChatEnabled = row.publicGroupChatEnabled === "on";
		if (row.passiveGroupEnabled !== "inherit") out.passiveGroupEnabled = row.passiveGroupEnabled === "on";
		if (row.passiveIntervalSeconds.trim() !== "") out.passiveIntervalSeconds = Number(row.passiveIntervalSeconds.trim());
		if (row.passiveMessageCount.trim() !== "") out.passiveMessageCount = Number(row.passiveMessageCount.trim());
		if (row.passiveTicketPolicy !== "inherit") out.passiveTicketPolicy = row.passiveTicketPolicy;
		if (row.defaultProjectId.trim()) out.defaultProjectId = row.defaultProjectId.trim();
		const instructions = row.observerInstructions.trim();
		const focusTopics = row.observerFocusTopics.map((item) => item.trim()).filter(Boolean);
		const ignoreTopics = row.observerIgnoreTopics.map((item) => item.trim()).filter(Boolean);
		if (instructions || focusTopics.length > 0 || ignoreTopics.length > 0) out.observerCriteria = {
			...instructions ? { instructions } : {},
			...focusTopics.length > 0 ? { focusTopics } : {},
			...ignoreTopics.length > 0 ? { ignoreTopics } : {}
		};
		return out;
	});
}
function ObserverTopicList(t0) {
	const $ = (0, react_compiler_runtime.c)(23);
	const { id, value, disabled, describedBy, onChange } = t0;
	const { t } = useTranslation();
	const [adding, setAdding] = (0, react.useState)(false);
	const [draft, setDraft] = (0, react.useState)("");
	const [draftError, setDraftError] = (0, react.useState)(false);
	const inputRef = (0, react.useRef)(null);
	const items = value.map(_temp$37).filter(Boolean);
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
		const tokens = raw.split(/[,，\r\n]+/).map(_temp2$26).filter(Boolean);
		if (tokens.length === 0) {
			setDraft("");
			setDraftError(false);
			if (!keepOpen) setAdding(false);
			return true;
		}
		const next = [...items];
		const seen = new Set(items.map(_temp3$16));
		const invalidTokens = [];
		for (const token_0 of tokens) {
			if (token_0.length > 100 || next.length >= 50) {
				invalidTokens.push(token_0);
				continue;
			}
			const key = token_0.toLowerCase();
			if (!seen.has(key)) {
				seen.add(key);
				next.push(token_0);
			}
		}
		if (next.length !== items.length) onChange(next);
		setDraft(invalidTokens.join(", "));
		setDraftError(invalidTokens.length > 0);
		if (invalidTokens.length === 0 && !keepOpen) setAdding(false);
		return invalidTokens.length === 0;
	};
	const remove = (target) => {
		onChange(items.filter((item) => item !== target));
	};
	const t4 = "flex flex-col gap-1.5";
	const t5 = "flex flex-wrap items-center gap-1.5";
	const t6 = items.map((topic) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
		className: "inline-flex h-7 max-w-full items-center gap-1 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) pr-1.5 pl-2.5 text-xs text-(--dsw-alias-label-primary)",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "truncate",
			children: topic
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
			type: "button",
			disabled,
			"aria-label": t("settingAdministratorsRemove", { name: topic }),
			onClick: () => remove(topic),
			className: "inline-flex size-4 cursor-pointer items-center justify-center rounded border-0 bg-transparent p-0 text-(--dsw-alias-label-tertiary) hover:bg-(--dsw-alias-interactive-bg-hover) hover:text-(--dsw-alias-label-primary) focus-visible:outline-2 focus-visible:outline-(--dsw-alias-state-business-primary) disabled:cursor-default",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconCloseOutlineRegular, { size: 11 })
		})]
	}, topic));
	let t7;
	if ($[3] !== adding || $[4] !== commit || $[5] !== describedBy || $[6] !== disabled || $[7] !== draft || $[8] !== draftError || $[9] !== id || $[10] !== items || $[11] !== t) {
		t7 = adding ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
			ref: inputRef,
			id,
			type: "text",
			value: draft,
			disabled,
			autoComplete: "off",
			"aria-invalid": draftError,
			"aria-describedby": describedBy,
			placeholder: t("channelChatObserverTopicPlaceholder"),
			onChange: (event) => {
				const nextValue = event.target.value;
				if (!("isComposing" in event.nativeEvent && Boolean(event.nativeEvent.isComposing)) && /[,，]$/.test(nextValue)) {
					commit(nextValue, true);
					return;
				}
				setDraft(nextValue);
				setDraftError(false);
			},
			onKeyDown: (event_0) => {
				if (event_0.nativeEvent.isComposing) return;
				if (event_0.key === "Enter" || event_0.key === "," || event_0.key === "，") {
					event_0.preventDefault();
					commit(draft, event_0.key !== "Enter");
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
			className: `h-7 w-48 rounded-lg border bg-(--dsw-alias-bg-layer-1) px-2.5 font-[inherit] text-xs text-(--dsw-alias-label-primary) outline-none placeholder:text-(--dsw-alias-label-tertiary) ${draftError ? "border-(--dsw-alias-state-error-primary)" : "border-(--dsw-alias-state-business-primary)"}`
		}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
			id,
			type: "button",
			disabled: disabled || items.length >= 50,
			onClick: () => setAdding(true),
			className: "inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-dashed border-(--dsw-alias-border-l2) bg-transparent px-2.5 font-[inherit] text-xs text-(--dsw-alias-label-secondary) outline-none transition-colors hover:border-(--dsw-alias-border-l1) hover:bg-(--dsw-alias-interactive-bg-hover) hover:text-(--dsw-alias-label-primary) focus-visible:outline-2 focus-visible:outline-(--dsw-alias-state-business-primary) disabled:cursor-default disabled:opacity-50",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconPlusOutlineRegular, { size: 12 }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("channelChatObserverTopicAdd") })]
		});
		$[3] = adding;
		$[4] = commit;
		$[5] = describedBy;
		$[6] = disabled;
		$[7] = draft;
		$[8] = draftError;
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
	if ($[17] !== draftError || $[18] !== t) {
		t9 = draftError && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			className: "m-0 text-xs text-(--dsw-alias-state-error-primary)",
			children: t("channelChatObserverTopicInvalid")
		});
		$[17] = draftError;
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
function _temp3$16(entry_0) {
	return entry_0.toLowerCase();
}
function _temp2$26(token) {
	return token.trim();
}
function _temp$37(entry) {
	return entry.trim();
}
function InlineChoiceMenu(t0) {
	const $ = (0, react_compiler_runtime.c)(25);
	const { label, value, options, disabled, onChange } = t0;
	const [open, setOpen] = (0, react.useState)(false);
	let t1;
	if ($[0] !== options) {
		t1 = options.map(_temp4$10);
		$[0] = options;
		$[1] = t1;
	} else t1 = $[1];
	const items = t1;
	let t2;
	if ($[2] !== options || $[3] !== value) {
		t2 = options.find((option_0) => option_0.id === value)?.label ?? options[0]?.label ?? "";
		$[2] = options;
		$[3] = value;
		$[4] = t2;
	} else t2 = $[4];
	const currentLabel = t2;
	let t3;
	if ($[5] === Symbol.for("react.memo_cache_sentinel")) {
		t3 = () => setOpen(false);
		$[5] = t3;
	} else t3 = $[5];
	let t4;
	if ($[6] !== onChange) {
		t4 = (next) => {
			setOpen(false);
			onChange(next);
		};
		$[6] = onChange;
		$[7] = t4;
	} else t4 = $[7];
	const t5 = `${label}: ${currentLabel}`;
	let t6;
	if ($[8] === Symbol.for("react.memo_cache_sentinel")) {
		t6 = () => setOpen(_temp5$7);
		$[8] = t6;
	} else t6 = $[8];
	let t7;
	if ($[9] !== currentLabel) {
		t7 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "truncate",
			children: currentLabel
		});
		$[9] = currentLabel;
		$[10] = t7;
	} else t7 = $[10];
	const t8 = `flex-none text-(--dsw-alias-label-tertiary) transition-transform duration-120 ${open ? "rotate-180" : ""}`;
	let t9;
	if ($[11] !== t8) {
		t9 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconChevronDownOutlineRegular, {
			size: 14,
			className: t8
		});
		$[11] = t8;
		$[12] = t9;
	} else t9 = $[12];
	let t10;
	if ($[13] !== disabled || $[14] !== open || $[15] !== t5 || $[16] !== t7 || $[17] !== t9) {
		t10 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
			type: "button",
			disabled,
			"aria-haspopup": "menu",
			"aria-expanded": open,
			"aria-label": t5,
			onClick: t6,
			className: "inline-flex h-8 w-full min-w-0 cursor-pointer items-center justify-between gap-1.5 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) pr-2 pl-2.5 text-xs leading-4 font-normal text-(--dsw-alias-label-primary) outline-none transition-colors hover:bg-(--dsw-alias-interactive-bg-hover) aria-[expanded=true]:bg-(--dsw-alias-interactive-bg-hover) focus-visible:ring-2 focus-visible:ring-(--dsw-alias-state-business-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)",
			children: [t7, t9]
		});
		$[13] = disabled;
		$[14] = open;
		$[15] = t5;
		$[16] = t7;
		$[17] = t9;
		$[18] = t10;
	} else t10 = $[18];
	let t11;
	if ($[19] !== items || $[20] !== open || $[21] !== t10 || $[22] !== t4 || $[23] !== value) {
		t11 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Menu, {
			open,
			onClose: t3,
			items,
			selectedId: value,
			onSelect: t4,
			align: "start",
			side: "bottom",
			portal: true,
			dense: true,
			minWidthFromAnchor: true,
			anchor: t10
		});
		$[19] = items;
		$[20] = open;
		$[21] = t10;
		$[22] = t4;
		$[23] = value;
		$[24] = t11;
	} else t11 = $[24];
	return t11;
}
function _temp5$7(prev) {
	return !prev;
}
function _temp4$10(option) {
	return {
		id: option.id,
		label: option.label
	};
}
function ChatGroupOverrides({ kind, listenMode, rows, projects = [], disabled, onChange }) {
	const { t } = useTranslation();
	const baseId = (0, react.useId)();
	const [openCriteria, setOpenCriteria] = (0, react.useState)({});
	const triOptions = [
		{
			id: "inherit",
			label: t("channelChatGroupInherit")
		},
		{
			id: "on",
			label: t("channelChatGroupOverrideOn")
		},
		{
			id: "off",
			label: t("channelChatGroupOverrideOff")
		}
	];
	const policyOptions = [
		{
			id: "inherit",
			label: t("channelChatGroupInherit")
		},
		{
			id: "require_approval",
			label: t("channelChatPolicyRequireApproval")
		},
		{
			id: "auto_create",
			label: t("channelChatPolicyAutoCreate")
		}
	];
	const addRow = () => {
		onChange([...rows, {
			key: nextRowKey(),
			chatId: "",
			name: "",
			enabled: true,
			directEnabled: "inherit",
			publicGroupChatEnabled: "inherit",
			passiveGroupEnabled: "inherit",
			passiveIntervalSeconds: "",
			passiveMessageCount: "",
			passiveTicketPolicy: "inherit",
			defaultProjectId: "",
			observerInstructions: "",
			observerFocusTopics: [],
			observerIgnoreTopics: []
		}]);
	};
	const updateRow = (key, patch) => {
		onChange(rows.map((row) => row.key === key ? {
			...row,
			...patch
		} : row));
	};
	const updateRowCriteria = (key_0, patch_0) => {
		setOpenCriteria((prev) => prev[key_0] === true ? prev : {
			...prev,
			[key_0]: true
		});
		updateRow(key_0, patch_0);
	};
	const removeRow = (key_1) => {
		onChange(rows.filter((row_0) => row_0.key !== key_1));
	};
	const idCounts = /* @__PURE__ */ new Map();
	for (const row_1 of rows) {
		const trimmed = row_1.chatId.trim();
		if (trimmed) idCounts.set(trimmed, (idCounts.get(trimmed) ?? 0) + 1);
	}
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: "flex flex-col gap-3",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "flex justify-end",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
				size: "sm",
				variant: "outline",
				icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconPlusOutlineRegular, { size: 14 }),
				disabled,
				onClick: addRow,
				children: t("channelChatGroupAdd")
			})
		}), rows.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-col gap-2",
			children: [listenMode === "allowlist" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				role: "status",
				className: "m-0 rounded-xl border border-(--dsw-alias-state-error-primary) px-3.5 py-2.5 text-xs leading-5 text-(--dsw-alias-state-error-primary)",
				children: t("channelChatGroupsEmptyAllowlistWarning")
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Empty, {
				compact: true,
				title: t("channelChatGroupsEmpty"),
				className: "rounded-xl border border-(--dsw-alias-border-l3) p-4 [&>p]:text-xs [&>p]:text-(--dsw-alias-label-tertiary)"
			})]
		}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
			className: "m-0 flex list-none flex-col gap-3 p-0",
			children: rows.map((row_2, index) => {
				const trimmedId = row_2.chatId.trim();
				const idInvalid = !trimmedId || /\s/.test(trimmedId) || (idCounts.get(trimmedId) ?? 0) > 1;
				const intervalInvalid = !isOptionalWholeNumberInRange(row_2.passiveIntervalSeconds, MAX_CHAT_INTERVAL_SECONDS);
				const countInvalid = !isOptionalWholeNumberInRange(row_2.passiveMessageCount, MAX_CHAT_MESSAGE_COUNT);
				const instructionsInvalid = row_2.observerInstructions.trim().length > MAX_OBSERVER_INSTRUCTIONS_LENGTH;
				const selectedProjectId = row_2.defaultProjectId.trim();
				const projectOptions = [
					{
						id: "",
						label: t("channelChatGroupProjectUnbound")
					},
					...projects.map((project) => ({
						id: project.id,
						label: project.name
					})),
					...selectedProjectId && !projects.some((project_0) => project_0.id === selectedProjectId) ? [{
						id: selectedProjectId,
						label: selectedProjectId
					}] : []
				];
				const hasCustomObserver = Boolean(row_2.observerInstructions.trim() || row_2.observerFocusTopics.some((item_0) => item_0.trim().length > 0) || row_2.observerIgnoreTopics.some((item) => item.trim().length > 0));
				const criteriaOpen = openCriteria[row_2.key] ?? hasCustomObserver;
				const rowPrefix = `${baseId}-${index}`;
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
					className: "flex flex-col gap-3 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) p-3.5",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-end gap-3",
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "flex min-w-44 flex-1 flex-col gap-1.5",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
										htmlFor: `${rowPrefix}-chat-id`,
										className: "text-xs font-medium text-(--dsw-alias-label-primary)",
										children: t("channelChatGroupIdLabel")
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
										id: `${rowPrefix}-chat-id`,
										value: row_2.chatId,
										disabled,
										"aria-invalid": idInvalid,
										placeholder: t(kind === "feishu" ? "channelChatGroupIdPlaceholderFeishu" : "channelChatGroupIdPlaceholderQq"),
										autoComplete: "off",
										spellCheck: false,
										className: "font-mono !text-xs",
										onChange: (event) => updateRow(row_2.key, { chatId: event.target.value })
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "flex min-w-36 flex-1 flex-col gap-1.5",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
										htmlFor: `${rowPrefix}-name`,
										className: "text-xs font-medium text-(--dsw-alias-label-primary)",
										children: t("channelChatGroupNameLabel")
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
										id: `${rowPrefix}-name`,
										value: row_2.name,
										disabled,
										placeholder: t("channelChatGroupNamePlaceholder"),
										autoComplete: "off",
										maxLength: 120,
										className: "!text-xs",
										onChange: (event_0) => updateRow(row_2.key, { name: event_0.target.value })
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "flex h-8 items-center gap-2.5",
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: "text-xs text-(--dsw-alias-label-secondary)",
											children: t("channelChatGroupEnabled")
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Switch, {
											checked: row_2.enabled,
											disabled,
											label: `${t("channelChatGroupEnabled")} ${trimmedId || index + 1}`,
											onChange: (enabled) => updateRow(row_2.key, { enabled })
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
											size: "sm",
											variant: "ghost",
											className: "text-(--dsw-alias-state-error-primary)!",
											disabled,
											onClick: () => removeRow(row_2.key),
											children: t("channelChatGroupRemove")
										})
									]
								})
							]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "grid gap-2.5 border-t border-(--dsw-alias-border-l3) pt-3 @min-[540px]:grid-cols-2 @min-[760px]:grid-cols-3",
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "flex flex-col gap-1",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "text-[11px] leading-4 text-(--dsw-alias-label-secondary)",
										children: t("channelChatDirectEnabled")
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(InlineChoiceMenu, {
										label: t("channelChatDirectEnabled"),
										value: row_2.directEnabled,
										options: triOptions,
										disabled,
										onChange: (directEnabled) => updateRow(row_2.key, { directEnabled })
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "flex flex-col gap-1",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "text-[11px] leading-4 text-(--dsw-alias-label-secondary)",
										children: t("channelChatGroupPublicGroupChat")
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(InlineChoiceMenu, {
										label: t("channelChatGroupPublicGroupChat"),
										value: row_2.publicGroupChatEnabled,
										options: triOptions,
										disabled,
										onChange: (publicGroupChatEnabled) => updateRow(row_2.key, { publicGroupChatEnabled })
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "flex flex-col gap-1",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "text-[11px] leading-4 text-(--dsw-alias-label-secondary)",
										children: t("channelChatPassiveEnabled")
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(InlineChoiceMenu, {
										label: t("channelChatPassiveEnabled"),
										value: row_2.passiveGroupEnabled,
										options: triOptions,
										disabled,
										onChange: (passiveGroupEnabled) => updateRow(row_2.key, { passiveGroupEnabled })
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "flex flex-col gap-1",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "text-[11px] leading-4 text-(--dsw-alias-label-secondary)",
										children: t("channelChatTicketPolicy")
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(InlineChoiceMenu, {
										label: t("channelChatTicketPolicy"),
										value: row_2.passiveTicketPolicy,
										options: policyOptions,
										disabled,
										onChange: (passiveTicketPolicy) => updateRow(row_2.key, { passiveTicketPolicy })
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "flex flex-col gap-1",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
										htmlFor: `${rowPrefix}-interval`,
										className: "text-[11px] leading-4 text-(--dsw-alias-label-secondary)",
										children: `${t("channelChatPassiveInterval")} (${t("settingSecondsUnit")})`
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
										id: `${rowPrefix}-interval`,
										type: "number",
										min: 0,
										max: MAX_CHAT_INTERVAL_SECONDS,
										step: 1,
										value: row_2.passiveIntervalSeconds,
										disabled,
										"aria-invalid": intervalInvalid,
										placeholder: t("channelChatGroupInherit"),
										className: "tabular-nums !text-xs",
										onChange: (event_1) => updateRow(row_2.key, { passiveIntervalSeconds: event_1.target.value })
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "flex flex-col gap-1",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
										htmlFor: `${rowPrefix}-count`,
										className: "text-[11px] leading-4 text-(--dsw-alias-label-secondary)",
										children: `${t("channelChatPassiveCount")} (${t("channelChatMessagesUnit")})`
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
										id: `${rowPrefix}-count`,
										type: "number",
										min: 0,
										max: MAX_CHAT_MESSAGE_COUNT,
										step: 1,
										value: row_2.passiveMessageCount,
										disabled,
										"aria-invalid": countInvalid,
										placeholder: t("channelChatGroupInherit"),
										className: "tabular-nums !text-xs",
										onChange: (event_2) => updateRow(row_2.key, { passiveMessageCount: event_2.target.value })
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "flex flex-col gap-1",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "text-[11px] leading-4 text-(--dsw-alias-label-secondary)",
										children: t("channelChatGroupDefaultProject")
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(InlineChoiceMenu, {
										label: t("channelChatGroupDefaultProject"),
										value: selectedProjectId,
										options: projectOptions,
										disabled,
										onChange: (defaultProjectId) => updateRow(row_2.key, { defaultProjectId })
									})]
								})
							]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "flex flex-col gap-2.5 border-t border-(--dsw-alias-border-l3) pt-2.5",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
								type: "button",
								"aria-expanded": criteriaOpen,
								"aria-controls": `${rowPrefix}-observer`,
								onClick: () => setOpenCriteria((prev_0) => ({
									...prev_0,
									[row_2.key]: !criteriaOpen
								})),
								className: "flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border-0 bg-transparent px-1 py-1 text-left outline-none transition-colors hover:bg-(--dsw-alias-interactive-bg-hover) focus-visible:ring-2 focus-visible:ring-(--dsw-alias-state-business-primary)",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									className: "inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-(--dsw-alias-label-primary)",
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconChevronDownOutlineRegular, {
											size: 14,
											className: `flex-none text-(--dsw-alias-label-tertiary) transition-transform duration-120 ${criteriaOpen ? "" : "-rotate-90"}`
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: "truncate",
											children: t("channelChatGroupObserverTitle")
										}),
										hasCustomObserver && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
											tone: "info",
											children: t("channelChatGroupObserverCustomized")
										})
									]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "shrink-0 text-[11px] text-(--dsw-alias-label-tertiary)",
									children: t("channelChatGroupObserverInheritHint")
								})]
							}), criteriaOpen && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								id: `${rowPrefix}-observer`,
								className: "flex flex-col gap-3 px-1 pb-0.5",
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										id: `${rowPrefix}-observer-help`,
										className: "m-0 text-[11px] leading-4 text-(--dsw-alias-label-secondary)",
										children: t("channelChatGroupObserverHelp")
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: "flex flex-col gap-1.5",
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
											htmlFor: `${rowPrefix}-observer-instructions`,
											className: "text-[11px] leading-4 text-(--dsw-alias-label-secondary)",
											children: t("channelChatObserverInstructions")
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
											id: `${rowPrefix}-observer-instructions`,
											rows: 2,
											maxLength: 2e3,
											value: row_2.observerInstructions,
											disabled,
											"aria-invalid": instructionsInvalid,
											"aria-describedby": `${rowPrefix}-observer-help`,
											placeholder: t("channelChatGroupObserverInstructionsPlaceholder"),
											onChange: (event_3) => updateRowCriteria(row_2.key, { observerInstructions: event_3.target.value }),
											className: "min-h-[54px] w-full resize-y rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-2.5 py-1.5 font-[inherit] text-xs leading-5 text-(--dsw-alias-label-primary) outline-none transition-colors placeholder:text-(--dsw-alias-label-dimmed) focus:border-(--dsw-alias-state-business-primary) aria-[invalid=true]:border-(--dsw-alias-state-error-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)"
										})]
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: "grid gap-3 @min-[540px]:grid-cols-2",
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: "flex flex-col gap-1.5",
											children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												id: `${rowPrefix}-focus-label`,
												className: "text-[11px] leading-4 text-(--dsw-alias-label-secondary)",
												children: t("channelChatObserverFocusTopics")
											}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ObserverTopicList, {
												id: `${rowPrefix}-focus-topics`,
												value: row_2.observerFocusTopics,
												disabled,
												describedBy: `${rowPrefix}-focus-label`,
												onChange: (observerFocusTopics) => updateRowCriteria(row_2.key, { observerFocusTopics })
											})]
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: "flex flex-col gap-1.5",
											children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												id: `${rowPrefix}-ignore-label`,
												className: "text-[11px] leading-4 text-(--dsw-alias-label-secondary)",
												children: t("channelChatObserverIgnoreTopics")
											}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ObserverTopicList, {
												id: `${rowPrefix}-ignore-topics`,
												value: row_2.observerIgnoreTopics,
												disabled,
												describedBy: `${rowPrefix}-ignore-label`,
												onChange: (observerIgnoreTopics) => updateRowCriteria(row_2.key, { observerIgnoreTopics })
											})]
										})]
									})
								]
							})]
						})
					]
				}, row_2.key);
			})
		})]
	});
}
// src/client/pages/channel/detail/components/chat-qr-bind.tsx
function ChatQrBind({ kind, disabled, primary = false, onBound }) {
	const { t } = useTranslation();
	const client = (0, _tanstack_react_query.useQueryClient)();
	const [session, setSession] = (0, react.useState)(null);
	const [startError, setStartError] = (0, react.useState)(null);
	const startAuth = (0, _tanstack_react_query.useMutation)({
		mutationFn: () => postApiSupermeshChannelIdAuthentication({ id: kind }, {}),
		onSuccess: (data) => {
			setStartError(null);
			if (data.status === "succeeded") {
				setSession(null);
				onBound?.(data.account?.login);
				return;
			}
			setSession(data);
		},
		onError: (error) => {
			setStartError(error instanceof Error ? error.message : "qr_start_failed");
		},
		onSettled: () => client.invalidateQueries({ queryKey: keys.channel })
	});
	const authId = session?.id ?? "";
	const poll = (0, _tanstack_react_query.useQuery)({
		queryKey: keys.channelAuthentication(kind, authId),
		queryFn: async ({ signal }) => {
			const next = await getApiSupermeshChannelIdAuthenticationAuthenticationId({
				id: kind,
				authenticationId: authId
			}, { signal });
			if (next.status === "succeeded") {
				setSession(null);
				await client.invalidateQueries({ queryKey: keys.channel });
				onBound?.(next.account?.login);
			}
			return next;
		},
		enabled: Boolean(authId),
		staleTime: 0,
		refetchInterval: (query) => (query.state.data?.status ?? session?.status) === "pending" ? 1500 : false
	});
	const current = session ? poll.data ?? session : null;
	const safeQrDataUrl = current?.qrCodeDataUrl?.startsWith("data:image/") ? current.qrCodeDataUrl : null;
	const isPending = startAuth.isPending || current?.status === "pending";
	const handleRefresh = () => {
		setStartError(null);
		startAuth.mutate(void 0, { onSuccess: (next_0) => {
			if (next_0.status !== "succeeded" && next_0.id === authId) poll.refetch();
		} });
	};
	const handleCancel = () => {
		setSession(null);
		setStartError(null);
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: "flex flex-col gap-3",
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "flex flex-wrap items-center justify-between gap-3",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "min-w-0 flex-1 basis-52",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", {
						className: "m-0 text-xs font-medium text-(--dsw-alias-label-primary)",
						children: t("channelQqQrSectionTitle")
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: "m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)",
						children: t("channelQqQrSectionHelp")
					})]
				}), !current && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
					size: "sm",
					variant: primary ? "primary" : "outline",
					disabled: disabled || startAuth.isPending,
					onClick: () => startAuth.mutate(),
					children: t(startAuth.isPending ? "channelQqQrGenerating" : "channelQqQrBind")
				})]
			}),
			startError && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				role: "alert",
				className: "m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)",
				children: t("channelQqQrFailed", { error: startError })
			}),
			current && current.status !== "succeeded" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "flex flex-wrap items-center gap-4 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) p-4",
				children: [safeQrDataUrl && current.status === "pending" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("img", {
					src: safeQrDataUrl,
					alt: t("channelQqQrAlt"),
					className: "size-40 shrink-0 rounded-xl border border-(--dsw-alias-border-l3) bg-white p-2"
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "flex min-w-48 flex-1 flex-col gap-2.5",
					children: [
						current.status === "pending" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
							role: "status",
							className: "m-0 inline-flex items-center gap-2 text-xs leading-5 text-(--dsw-alias-label-primary)",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.StateDot, {
								state: "ongoing",
								size: 12
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t(safeQrDataUrl ? "channelQqQrScanHint" : "channelQqQrGenerating") })]
						}),
						current.status === "failed" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							role: "alert",
							className: "m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)",
							children: current.error === "qr_expired" ? t("channelQqQrExpired") : t("channelQqQrFailed", { error: current.error || current.output })
						}),
						poll.error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							role: "alert",
							className: "m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)",
							children: t("channelQqQrFailed", { error: poll.error instanceof Error ? poll.error.message : "poll_failed" })
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-center gap-2",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
								size: "sm",
								variant: "outline",
								disabled: disabled || startAuth.isPending,
								onClick: handleRefresh,
								children: t("channelQqQrRefresh")
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
								size: "sm",
								variant: "ghost",
								disabled: startAuth.isPending,
								onClick: handleCancel,
								children: t(isPending ? "channelQqQrCancel" : "channelCancel")
							})]
						})
					]
				})]
			})
		]
	});
}
// src/utils/display.ts
const HEX32_MENTION_RE = /<@!?[0-9a-f]{32}>/gi;
const ROBOT_ID_RE = /^ROBOT\d+\.\d+_/;
const HEX32_RE = /^[0-9a-f]{32}$/i;
const GIT_SHA_RE = /^[0-9a-f]{40}$/i;
const FEISHU_ID_RE = /^(?:oc|ou|om|on|cli)_[a-z0-9]{12,}$/i;
const INTERNAL_PREFIX_RE = /^(?:github|gitlab|qq|feishu|wechat):/;
const OPAQUE_TOKEN_RE = /^(?=.*\d)[\w.-]{28,}$/;
const GITHUB_URL_RE = /^https?:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/(pull|issues)\/([1-9]\d*)(?:[/?#]|$)/i;
const GITLAB_URL_RE = /^https?:\/\/[^/\s]+\/(.+?)(?:\/-)?\/(merge_requests|issues)\/([1-9]\d*)(?:[/?#]|$)/i;
const GITHUB_COLON_REF_RE = /^([\w.-]+\/[\w.-]+):([1-9]\d*)$/;
const FORGE_HASH_REF_RE = /^([\w.-]+\/[\w.-]+)([#!])([1-9]\d*)$/;
const GITLAB_REF_RE = /^https?:\/\/[^/\s]+\/(.+?):(issue|pull):([1-9]\d*)$/i;
const BRANCH_CI_REF_RE = /^(.+):branch:(.+)$/;
const CHAT_SCOPE_REF_RE = /^(group|c2c|dm):(.+)$/i;
function escapeRegex(value) {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function middleEllipsis(value, options = 20) {
	const chars = [...value];
	let maxLength;
	let head;
	let tail;
	if (typeof options === "number") {
		maxLength = Math.max(0, Math.trunc(options));
		head = Math.ceil((maxLength - 1) * .6);
		tail = Math.max(1, maxLength - 1 - head);
	} else {
		const hasBoth = options.head !== void 0 && options.tail !== void 0;
		maxLength = Math.max(0, Math.trunc(options.maxLength ?? (hasBoth ? options.head + options.tail + 1 : 20)));
		head = options.head !== void 0 ? Math.trunc(options.head) : Math.ceil((maxLength - 1) * .6);
		tail = options.tail !== void 0 ? Math.trunc(options.tail) : Math.max(1, maxLength - 1 - head);
	}
	if (chars.length <= maxLength) return value;
	if (maxLength <= 1) return chars.slice(0, maxLength).join("");
	if (maxLength <= 3) return `${chars.slice(0, maxLength - 1).join("")}…`;
	const safeHead = Math.max(1, Math.min(head, maxLength - 2));
	const safeTail = Math.max(1, Math.min(tail, maxLength - 1 - safeHead));
	return `${chars.slice(0, safeHead).join("")}…${chars.slice(-safeTail).join("")}`;
}
function isOpaqueIdentifier(value) {
	const trimmed = value?.trim();
	if (!trimmed) return false;
	return ROBOT_ID_RE.test(trimmed) || HEX32_RE.test(trimmed) || GIT_SHA_RE.test(trimmed) || FEISHU_ID_RE.test(trimmed) || INTERNAL_PREFIX_RE.test(trimmed) || OPAQUE_TOKEN_RE.test(trimmed);
}
function stripQqMentions(text, extraIds) {
	if (!text) return "";
	const extraPatterns = (extraIds ?? []).map((id) => id?.trim()).filter((id) => Boolean(id)).map((id) => new RegExp(`<@!?${escapeRegex(id)}>`, "g"));
	const patterns = [HEX32_MENTION_RE, ...extraPatterns];
	return text.split("\n").map((line) => {
		let next = line;
		let touched = false;
		for (const pattern of patterns) {
			const replaced = next.replace(pattern, " ");
			if (replaced !== next) {
				next = replaced;
				touched = true;
			}
		}
		return touched ? next.replace(/[ \t]{2,}/g, " ").trim() : line.trimEnd();
	}).join("\n").trim();
}
function sanitizeChatText(text) {
	return stripQqMentions(text);
}
function sanitizeChatTitle(title, fallback = "") {
	if (!title) return fallback;
	return stripQqMentions(title).replace(/\s+/g, " ").replace(/^((?:QQ|飞书|微信)\s*(?:群聊|私聊))\s*([：:])\s*/, (_, prefix, sep) => sep === ":" ? `${prefix}: ` : `${prefix}：`).replace(/^((?:QQ|飞书|微信)\s*(?:群聊|私聊))\s*[：:]\s*$/, "$1").trim() || fallback;
}
function formatActorDisplay(actorName, fallbackId) {
	const name = actorName?.trim() ?? "";
	const id = fallbackId?.trim() ?? "";
	if (name && !isOpaqueIdentifier(name)) return name;
	const raw = name || id;
	if (!raw) return "";
	return isOpaqueIdentifier(raw) || raw.length > 20 ? middleEllipsis(raw, {
		head: 8,
		tail: 6
	}) : raw;
}
function parseThreadTarget(input) {
	const url = input.url?.trim() ?? "";
	const ghUrl = GITHUB_URL_RE.exec(url);
	if (ghUrl) return {
		type: "forge",
		repo: ghUrl[1],
		kind: ghUrl[2].toLowerCase() === "pull" ? "pull" : "issue",
		number: ghUrl[3],
		symbol: "#"
	};
	const glUrl = GITLAB_URL_RE.exec(url);
	if (glUrl) {
		const kind = glUrl[2].toLowerCase() === "merge_requests" ? "pull" : "issue";
		return {
			type: "forge",
			repo: glUrl[1],
			kind,
			number: glUrl[3],
			symbol: kind === "pull" ? "!" : "#"
		};
	}
	const channel = input.channelId?.trim().toLowerCase() ?? /^(github|gitlab|qq|feishu|wechat):/i.exec(input.threadId?.trim() ?? "")?.[1]?.toLowerCase() ?? "";
	const rawRef = input.refId?.trim() || (input.threadId?.trim() ? channel && input.threadId.trim().toLowerCase().startsWith(`${channel}:`) ? input.threadId.trim().slice(channel.length + 1) : input.threadId.trim() : "");
	const ghRef = GITHUB_COLON_REF_RE.exec(rawRef);
	if (ghRef) return {
		type: "forge",
		repo: ghRef[1],
		number: ghRef[2],
		kind: input.kind === "pull" ? "pull" : "issue",
		symbol: "#"
	};
	const hashRef = FORGE_HASH_REF_RE.exec(rawRef);
	if (hashRef) {
		const symbol = hashRef[2];
		return {
			type: "forge",
			repo: hashRef[1],
			number: hashRef[3],
			kind: symbol === "!" || input.kind === "pull" ? "pull" : "issue",
			symbol
		};
	}
	const glRef = GITLAB_REF_RE.exec(rawRef);
	if (glRef) {
		const kind = glRef[2].toLowerCase() === "pull" ? "pull" : "issue";
		return {
			type: "forge",
			repo: glRef[1],
			kind,
			number: glRef[3],
			symbol: kind === "pull" ? "!" : "#"
		};
	}
	const branchCi = BRANCH_CI_REF_RE.exec(rawRef);
	if (branchCi) return {
		type: "branch_ci",
		repo: branchCi[1],
		branch: branchCi[2]
	};
	const chatScope = CHAT_SCOPE_REF_RE.exec(rawRef);
	if (chatScope) return {
		type: "chat",
		scope: chatScope[1].toLowerCase() === "group" ? "group" : "direct",
		chatId: chatScope[2]
	};
	if (input.kind === "chat" || channel === "feishu" || channel === "qq" || channel === "wechat") {
		const colon = rawRef.indexOf(":");
		if (colon > 0) return {
			type: "chat",
			scope: "group",
			chatId: rawRef.slice(0, colon),
			anchorId: rawRef.slice(colon + 1)
		};
		if (rawRef) return {
			type: "chat",
			scope: "group",
			chatId: rawRef
		};
	}
	return {
		type: "raw",
		value: rawRef || input.threadId?.trim() || ""
	};
}
const CHANNEL_LABELS = {
	qq: "QQ",
	feishu: "飞书",
	wechat: "微信",
	github: "GitHub",
	gitlab: "GitLab"
};
/** 投递目标的会话描述：失败回报、概览和收件箱都用同一句，别让人再从内部 id 反推是哪个群。 */
function formatDeliveryTarget(input) {
	return `${CHANNEL_LABELS[input.channelId] ?? input.channelId} ${input.kind === "chat" ? /^(?:c2c|dm):/i.test(input.refId) ? "私聊" : "群聊" : input.kind === "pull" ? "PR" : input.kind} ${input.refId}`;
}
// src/client/pages/channel/detail/components/chat-user-list.tsx
const MAX_USER_ITEMS = 200;
function isValidChatUserId(value) {
	return value.length > 0 && value.length <= 256 && !/[\s,]/.test(value);
}
function formatShortMemberId(value) {
	return middleEllipsis(value, {
		maxLength: 18,
		head: 8,
		tail: 6
	});
}
function ChatUserList({ id, value, disabled, describedBy, members = [], bindings = [], placeholder, pickMode = "access", excludedMemberIds, onSelectMember, onChange }) {
	const { t } = useTranslation();
	const [adding, setAdding] = (0, react.useState)(false);
	const [pickerOpen, setPickerOpen] = (0, react.useState)(false);
	const [draft, setDraft] = (0, react.useState)("");
	const [draftError, setDraftError] = (0, react.useState)(false);
	const inputRef = (0, react.useRef)(null);
	const items = value.map((entry) => entry.trim()).filter(Boolean);
	const selectedKeys = new Set(items.map((entry_0) => entry_0.toLowerCase()));
	(0, react.useEffect)(() => {
		if (adding) inputRef.current?.focus();
	}, [adding]);
	const memberById = /* @__PURE__ */ new Map();
	for (const member of members) memberById.set(member.senderId.toLowerCase(), member);
	const bindingByAccount = /* @__PURE__ */ new Map();
	const accountByUserId = /* @__PURE__ */ new Map();
	for (const binding of bindings) {
		const account = binding.account.trim();
		if (!account) continue;
		bindingByAccount.set(account.toLowerCase(), binding);
		for (const userId of binding.userIds) {
			const key = userId.trim().toLowerCase();
			if (key && !accountByUserId.has(key)) accountByUserId.set(key, account);
		}
	}
	const commit = (raw, keepOpen = false) => {
		const tokens = raw.split(/[,\s]+/).map((token) => token.trim()).filter(Boolean);
		if (tokens.length === 0) {
			setDraft("");
			setDraftError(false);
			if (!keepOpen) setAdding(false);
			return true;
		}
		const next = [...items];
		const seen = new Set(items.map((entry_1) => entry_1.toLowerCase()));
		const invalidTokens = [];
		for (const token_0 of tokens) {
			if (!isValidChatUserId(token_0) || next.length >= MAX_USER_ITEMS) {
				invalidTokens.push(token_0);
				continue;
			}
			const key_0 = token_0.toLowerCase();
			if (!seen.has(key_0)) {
				seen.add(key_0);
				next.push(token_0);
			}
		}
		if (next.length !== items.length) onChange(next);
		setDraft(invalidTokens.join(" "));
		setDraftError(invalidTokens.length > 0);
		if (invalidTokens.length === 0 && !keepOpen) setAdding(false);
		return invalidTokens.length === 0;
	};
	const remove = (target) => {
		onChange(items.filter((item) => item !== target));
	};
	const pickerEntries = [];
	const pickerActionById = /* @__PURE__ */ new Map();
	if (pickMode === "access") for (const binding_0 of bindings) {
		const account_0 = binding_0.account.trim();
		if (!account_0 || selectedKeys.has(account_0.toLowerCase())) continue;
		const entryId = `account:${account_0}`;
		pickerEntries.push({
			id: entryId,
			label: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "flex max-w-72 flex-col gap-0.5 py-0.5",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					className: "flex items-center gap-1.5 text-xs leading-4 font-medium text-(--dsw-alias-label-primary)",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "truncate",
						children: account_0
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "shrink-0 rounded bg-(--dsw-alias-card-fill) px-1.5 py-0.5 text-[10px] font-normal text-(--dsw-alias-label-secondary)",
						children: t("channelChatMemberBoundTag", { count: binding_0.userIds.length })
					})]
				})
			})
		});
		pickerActionById.set(entryId, () => {
			if (items.length < MAX_USER_ITEMS && !selectedKeys.has(account_0.toLowerCase())) onChange([...items, account_0]);
		});
	}
	for (const member_0 of members) {
		const memberKey = member_0.senderId.toLowerCase();
		const boundAccount = accountByUserId.get(memberKey) ?? member_0.boundAccount;
		if (pickMode === "member_id") {
			if (selectedKeys.has(memberKey) || excludedMemberIds?.has(memberKey)) continue;
		} else {
			if (selectedKeys.has(memberKey)) continue;
			if (boundAccount && selectedKeys.has(boundAccount.toLowerCase())) continue;
		}
		const targetValue = pickMode === "access" && boundAccount ? boundAccount : member_0.senderId;
		const scopeLabel = member_0.scope === "direct" ? t("channelChatMemberDirect") : member_0.chatTitle ? sanitizeChatTitle(member_0.chatTitle, formatShortMemberId(member_0.chatId)) : formatShortMemberId(member_0.chatId);
		const hasNickname = Boolean(member_0.senderName && member_0.senderName !== member_0.senderId);
		const entryId_0 = `member:${member_0.senderId}`;
		pickerEntries.push({
			id: entryId_0,
			label: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				className: "flex max-w-80 flex-col gap-0.5 py-0.5",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					className: "flex items-center gap-1.5 text-xs leading-4 font-medium text-(--dsw-alias-label-primary)",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "truncate",
							children: hasNickname ? member_0.senderName : formatShortMemberId(member_0.senderId)
						}),
						boundAccount && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "shrink-0 rounded bg-(--dsw-alias-card-fill) px-1.5 py-0.5 text-[10px] font-normal text-(--dsw-alias-label-secondary)",
							children: t("channelChatMemberBoundTo", { account: boundAccount })
						}),
						member_0.lastDroppedReason === "user_not_allowed" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "shrink-0 rounded bg-(--dsw-alias-card-fill) px-1.5 py-0.5 text-[10px] font-normal text-(--dsw-alias-state-error-primary)",
							children: t("channelChatMemberDropped")
						})
					]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					title: member_0.senderId,
					className: "truncate font-mono text-[11px] leading-4 text-(--dsw-alias-label-tertiary)",
					children: `${formatShortMemberId(member_0.senderId)} · ${scopeLabel}`
				})]
			})
		});
		pickerActionById.set(entryId_0, () => {
			if (items.length >= MAX_USER_ITEMS) return;
			if (!selectedKeys.has(targetValue.toLowerCase())) {
				const next_0 = [...items, targetValue];
				if (onSelectMember) onSelectMember(member_0, next_0);
				else onChange(next_0);
			}
		});
	}
	if (pickerEntries.length === 0) pickerEntries.push({
		id: "empty",
		disabled: true,
		label: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "block max-w-72 py-0.5 text-xs leading-4 whitespace-normal text-(--dsw-alias-label-tertiary)",
			children: t("channelChatMemberPickerEmpty")
		})
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: "flex flex-col gap-1.5",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-wrap items-center gap-1.5",
			"aria-describedby": describedBy,
			children: [
				items.map((userId_0) => {
					const key_1 = userId_0.toLowerCase();
					const matchedMember = memberById.get(key_1);
					const matchedBinding = pickMode === "access" ? bindingByAccount.get(key_1) : void 0;
					const hasNickname_0 = Boolean(matchedMember && matchedMember.senderName && matchedMember.senderName !== matchedMember.senderId);
					return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
						title: matchedMember ? `${matchedMember.senderName} (${userId_0})` : userId_0,
						className: "inline-flex h-7 max-w-full items-center gap-1.5 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) pr-1.5 pl-2.5 text-xs text-(--dsw-alias-label-primary)",
						children: [matchedBinding ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "truncate font-medium",
							children: userId_0
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "shrink-0 text-[11px] text-(--dsw-alias-label-tertiary)",
							children: t("channelChatMemberBoundTag", { count: matchedBinding.userIds.length })
						})] }) : hasNickname_0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "truncate font-medium",
							children: matchedMember.senderName
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "shrink-0 font-mono text-[11px] text-(--dsw-alias-label-tertiary)",
							children: formatShortMemberId(userId_0)
						})] }) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							title: userId_0,
							className: "whitespace-nowrap font-mono",
							children: formatShortMemberId(userId_0)
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							disabled,
							"aria-label": t("settingAdministratorsRemove", { name: userId_0 }),
							onClick: () => remove(userId_0),
							className: "inline-flex size-4 cursor-pointer items-center justify-center rounded border-0 bg-transparent p-0 text-(--dsw-alias-label-tertiary) hover:bg-(--dsw-alias-interactive-bg-hover) hover:text-(--dsw-alias-label-primary) focus-visible:outline-2 focus-visible:outline-(--dsw-alias-state-business-primary) disabled:cursor-default",
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconCloseOutlineRegular, { size: 11 })
						})]
					}, userId_0);
				}),
				adding ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
					ref: inputRef,
					id,
					type: "text",
					value: draft,
					disabled,
					autoComplete: "off",
					spellCheck: false,
					"aria-invalid": draftError,
					"aria-describedby": describedBy,
					placeholder: placeholder ?? t("channelChatUserPlaceholder"),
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
					className: `h-7 w-48 rounded-lg border bg-(--dsw-alias-bg-layer-1) px-2.5 font-[inherit] text-xs text-(--dsw-alias-label-primary) outline-none placeholder:text-(--dsw-alias-label-tertiary) ${draftError ? "border-(--dsw-alias-state-error-primary)" : "border-(--dsw-alias-state-business-primary)"}`
				}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
					id,
					type: "button",
					disabled: disabled || items.length >= MAX_USER_ITEMS,
					onClick: () => setAdding(true),
					className: "inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-dashed border-(--dsw-alias-border-l2) bg-transparent px-2.5 font-[inherit] text-xs text-(--dsw-alias-label-secondary) outline-none transition-colors hover:border-(--dsw-alias-border-l1) hover:bg-(--dsw-alias-interactive-bg-hover) hover:text-(--dsw-alias-label-primary) focus-visible:outline-2 focus-visible:outline-(--dsw-alias-state-business-primary) disabled:cursor-default disabled:opacity-50",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconPlusOutlineRegular, { size: 12 }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("settingAdministratorsAdd") })]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Menu, {
					open: pickerOpen,
					onClose: () => setPickerOpen(false),
					items: pickerEntries,
					onSelect: (selectedId) => {
						setPickerOpen(false);
						pickerActionById.get(selectedId)?.();
					},
					align: "start",
					side: "bottom",
					portal: true,
					anchor: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
						type: "button",
						disabled: disabled || items.length >= MAX_USER_ITEMS,
						"aria-haspopup": "menu",
						"aria-expanded": pickerOpen,
						onClick: () => setPickerOpen((open) => !open),
						className: "inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2) px-2.5 font-[inherit] text-xs text-(--dsw-alias-label-secondary) outline-none transition-colors hover:bg-(--dsw-alias-interactive-bg-hover) hover:text-(--dsw-alias-label-primary) focus-visible:outline-2 focus-visible:outline-(--dsw-alias-state-business-primary) disabled:cursor-default disabled:opacity-50",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("channelChatPickMember") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconChevronDownOutlineRegular, {
							size: 13,
							className: `flex-none transition-transform duration-120 ${pickerOpen ? "rotate-180" : ""}`
						})]
					})
				})
			]
		}), draftError && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			className: "m-0 text-xs text-(--dsw-alias-state-error-primary)",
			children: t("channelChatUserInvalid")
		})]
	});
}
// src/client/pages/channel/detail/components/chat-user-bindings.tsx
const MAX_BINDINGS = 200;
const MAX_ACCOUNT_LENGTH = 128;
let bindingDraftCounter = 0;
function nextBindingKey() {
	bindingDraftCounter += 1;
	return `binding-${bindingDraftCounter}`;
}
function isValidAccountName(value) {
	const trimmed = value.trim();
	return trimmed.length > 0 && trimmed.length <= MAX_ACCOUNT_LENGTH && !/[\s,]/.test(trimmed);
}
function toBindingDrafts(bindings) {
	return (bindings ?? []).map((item, index) => ({
		key: `saved-${index}-${item.account}`,
		account: item.account,
		userIds: [...item.userIds]
	}));
}
function areBindingDraftsValid(rows) {
	if (rows.length > MAX_BINDINGS) return false;
	const seenAccounts = /* @__PURE__ */ new Set();
	const seenIds = /* @__PURE__ */ new Set();
	for (const row of rows) {
		const account = row.account.trim();
		if (!isValidAccountName(account)) return false;
		const accountKey = account.toLowerCase();
		if (seenAccounts.has(accountKey)) return false;
		seenAccounts.add(accountKey);
		const userIds = row.userIds.map((item) => item.trim()).filter(Boolean);
		if (userIds.length === 0) return false;
		for (const userId of userIds) {
			if (!isValidChatUserId(userId)) return false;
			const idKey = userId.toLowerCase();
			if (seenIds.has(idKey)) return false;
			seenIds.add(idKey);
		}
	}
	return true;
}
function fromBindingDrafts(rows) {
	return rows.map((row) => ({
		account: row.account.trim(),
		userIds: row.userIds.map((item) => item.trim()).filter(Boolean)
	})).filter((row) => row.account.length > 0 && row.userIds.length > 0);
}
function ChatUserBindings(t0) {
	const $ = (0, react_compiler_runtime.c)(44);
	const { rows, members, disabled, onChange } = t0;
	const { t } = useTranslation();
	const baseId = (0, react.useId)();
	let t1;
	if ($[0] !== onChange || $[1] !== rows) {
		t1 = () => {
			onChange([...rows, {
				key: nextBindingKey(),
				account: "",
				userIds: []
			}]);
		};
		$[0] = onChange;
		$[1] = rows;
		$[2] = t1;
	} else t1 = $[2];
	const addRow = t1;
	let t2;
	if ($[3] !== onChange || $[4] !== rows) {
		t2 = (key, patch) => {
			onChange(rows.map((row) => row.key === key ? {
				...row,
				...patch
			} : row));
		};
		$[3] = onChange;
		$[4] = rows;
		$[5] = t2;
	} else t2 = $[5];
	const updateRow = t2;
	let t3;
	if ($[6] !== onChange || $[7] !== rows) {
		t3 = (key_0) => {
			onChange(rows.filter((row_0) => row_0.key !== key_0));
		};
		$[6] = onChange;
		$[7] = rows;
		$[8] = t3;
	} else t3 = $[8];
	const removeRow = t3;
	let t4;
	if ($[9] !== t) {
		t4 = t("channelChatBindingsTitle");
		$[9] = t;
		$[10] = t4;
	} else t4 = $[10];
	let t5;
	if ($[11] !== t4) {
		t5 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", {
			className: "m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)",
			children: t4
		});
		$[11] = t4;
		$[12] = t5;
	} else t5 = $[12];
	const t6 = `${baseId}-help`;
	let t7;
	if ($[13] !== t) {
		t7 = t("channelChatBindingsHelp");
		$[13] = t;
		$[14] = t7;
	} else t7 = $[14];
	let t8;
	if ($[15] !== t6 || $[16] !== t7) {
		t8 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			id: t6,
			className: "m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)",
			children: t7
		});
		$[15] = t6;
		$[16] = t7;
		$[17] = t8;
	} else t8 = $[17];
	let t9;
	if ($[18] !== t5 || $[19] !== t8) {
		t9 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "min-w-0 flex-1",
			children: [t5, t8]
		});
		$[18] = t5;
		$[19] = t8;
		$[20] = t9;
	} else t9 = $[20];
	const t10 = disabled || rows.length >= MAX_BINDINGS;
	let t11;
	if ($[21] === Symbol.for("react.memo_cache_sentinel")) {
		t11 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconPlusOutlineRegular, { size: 12 });
		$[21] = t11;
	} else t11 = $[21];
	let t12;
	if ($[22] !== t) {
		t12 = t("channelChatBindingAdd");
		$[22] = t;
		$[23] = t12;
	} else t12 = $[23];
	let t13;
	if ($[24] !== t12) {
		t13 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t12 });
		$[24] = t12;
		$[25] = t13;
	} else t13 = $[25];
	let t14;
	if ($[26] !== addRow || $[27] !== t10 || $[28] !== t13) {
		t14 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(_deepseek_ai_dsh_client_ui_primitives.Button, {
			type: "button",
			size: "sm",
			variant: "outline",
			disabled: t10,
			onClick: addRow,
			children: [t11, t13]
		});
		$[26] = addRow;
		$[27] = t10;
		$[28] = t13;
		$[29] = t14;
	} else t14 = $[29];
	let t15;
	if ($[30] !== t14 || $[31] !== t9) {
		t15 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-wrap items-start justify-between gap-2",
			children: [t9, t14]
		});
		$[30] = t14;
		$[31] = t9;
		$[32] = t15;
	} else t15 = $[32];
	let t16;
	if ($[33] !== baseId || $[34] !== disabled || $[35] !== members || $[36] !== removeRow || $[37] !== rows || $[38] !== t || $[39] !== updateRow) {
		t16 = rows.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "m-0 rounded-xl border border-dashed border-(--dsw-alias-border-l3) px-3.5 py-2.5 text-xs leading-5 text-(--dsw-alias-label-tertiary)",
			children: t("channelChatBindingsEmpty")
		}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "flex flex-col gap-2.5",
			children: rows.map((row_1) => {
				const accountTrimmed = row_1.account.trim();
				const accountDuplicate = Boolean(accountTrimmed && rows.some((other) => other.key !== row_1.key && other.account.trim().toLowerCase() === accountTrimmed.toLowerCase()));
				const accountInvalid = !isValidAccountName(row_1.account) || accountDuplicate;
				const otherBoundIds = /* @__PURE__ */ new Set();
				for (const other_0 of rows) {
					if (other_0.key === row_1.key) continue;
					for (const userId of other_0.userIds) {
						const key_1 = userId.trim().toLowerCase();
						if (key_1) otherBoundIds.add(key_1);
					}
				}
				const rowIdsId = `${baseId}-${row_1.key}-ids`;
				const rowAccountId = `${baseId}-${row_1.key}-account`;
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "flex flex-col gap-2.5 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) p-3",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-end justify-between gap-2.5",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "flex min-w-44 flex-1 flex-col gap-1",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
								htmlFor: rowAccountId,
								className: "text-[11px] font-medium text-(--dsw-alias-label-secondary)",
								children: t("channelChatBindingAccountLabel")
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
								id: rowAccountId,
								value: row_1.account,
								disabled,
								"aria-invalid": accountInvalid,
								placeholder: t("channelChatBindingAccountPlaceholder"),
								autoComplete: "off",
								spellCheck: false,
								maxLength: MAX_ACCOUNT_LENGTH,
								className: "!text-xs",
								onChange: (event) => updateRow(row_1.key, { account: event.target.value })
							})]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
							type: "button",
							size: "sm",
							variant: "ghost",
							disabled,
							onClick: () => removeRow(row_1.key),
							children: t("channelChatBindingRemove")
						})]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "flex flex-col gap-1",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "text-[11px] font-medium text-(--dsw-alias-label-secondary)",
							children: t("channelChatBindingIdsLabel")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChatUserList, {
							id: rowIdsId,
							value: row_1.userIds,
							disabled,
							describedBy: `${baseId}-help`,
							members,
							placeholder: t("channelChatBindingIdPlaceholder"),
							pickMode: "member_id",
							excludedMemberIds: otherBoundIds,
							onSelectMember: (member, nextUserIds) => {
								if (!row_1.account.trim() && member.senderName !== member.senderId && isValidAccountName(member.senderName)) updateRow(row_1.key, {
									account: member.senderName,
									userIds: nextUserIds
								});
								else updateRow(row_1.key, { userIds: nextUserIds });
							},
							onChange: (userIds) => updateRow(row_1.key, { userIds })
						})]
					})]
				}, row_1.key);
			})
		});
		$[33] = baseId;
		$[34] = disabled;
		$[35] = members;
		$[36] = removeRow;
		$[37] = rows;
		$[38] = t;
		$[39] = updateRow;
		$[40] = t16;
	} else t16 = $[40];
	let t17;
	if ($[41] !== t15 || $[42] !== t16) {
		t17 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-col gap-2.5",
			children: [t15, t16]
		});
		$[41] = t15;
		$[42] = t16;
		$[43] = t17;
	} else t17 = $[43];
	return t17;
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
// src/client/pages/channel/detail/components/chat.tsx
function createDefaultObserverDraft() {
	return {
		enabled: true,
		quietSeconds: 15,
		forceMessageCount: 30,
		forceWaitSeconds: 60,
		cooldownSeconds: 300,
		hourlyBudget: 120,
		criteria: {
			instructions: "",
			focusTopics: [],
			ignoreTopics: []
		}
	};
}
const DEFAULT_CHAT_FORM = {
	directEnabled: true,
	publicGroupChatEnabled: true,
	chatPersona: "",
	passiveGroupEnabled: false,
	passiveIntervalSeconds: 300,
	passiveMessageCount: 20,
	passiveTicketPolicy: "require_approval",
	groupListenMode: "all",
	allowUsers: [],
	denyUsers: []
};
function isWholeNumberInRange(value, max) {
	return Number.isInteger(value) && value >= 0 && value <= max;
}
function toFormDraft(config) {
	if (!config) return {
		...DEFAULT_CHAT_FORM,
		allowUsers: [],
		denyUsers: [],
		bindings: [],
		observer: createDefaultObserverDraft(),
		groups: []
	};
	const observer = config.observer;
	return {
		directEnabled: config.directEnabled,
		publicGroupChatEnabled: config.publicGroupChatEnabled ?? true,
		chatPersona: config.chatPersona ?? "",
		passiveGroupEnabled: config.passiveGroupEnabled,
		passiveIntervalSeconds: config.passiveIntervalSeconds,
		passiveMessageCount: config.passiveMessageCount,
		passiveTicketPolicy: config.passiveTicketPolicy,
		groupListenMode: config.groupListenMode,
		allowUsers: [...config.access.allowUsers],
		denyUsers: [...config.access.denyUsers],
		bindings: toBindingDrafts(config.access.bindings),
		observer: observer ? {
			enabled: observer.enabled,
			quietSeconds: observer.quietSeconds,
			forceMessageCount: observer.forceMessageCount,
			forceWaitSeconds: observer.forceWaitSeconds,
			cooldownSeconds: observer.cooldownSeconds,
			hourlyBudget: observer.hourlyBudget,
			criteria: {
				instructions: observer.criteria.instructions,
				focusTopics: [...observer.criteria.focusTopics],
				ignoreTopics: [...observer.criteria.ignoreTopics]
			}
		} : createDefaultObserverDraft(),
		groups: toGroupDrafts(config.groups)
	};
}
function serializeDraftSignature(form) {
	return JSON.stringify({
		directEnabled: form.directEnabled,
		publicGroupChatEnabled: form.publicGroupChatEnabled,
		chatPersona: form.chatPersona.trim(),
		passiveGroupEnabled: form.passiveGroupEnabled,
		passiveIntervalSeconds: form.passiveIntervalSeconds,
		passiveMessageCount: form.passiveMessageCount,
		passiveTicketPolicy: form.passiveTicketPolicy,
		groupListenMode: form.groupListenMode,
		allowUsers: form.allowUsers.map((item) => item.trim()).filter(Boolean),
		denyUsers: form.denyUsers.map((item) => item.trim()).filter(Boolean),
		bindings: form.bindings.map((binding) => ({
			account: binding.account.trim(),
			userIds: binding.userIds.map((item) => item.trim()).filter(Boolean)
		})),
		observer: {
			enabled: form.observer.enabled,
			quietSeconds: form.observer.quietSeconds,
			forceMessageCount: form.observer.forceMessageCount,
			forceWaitSeconds: form.observer.forceWaitSeconds,
			cooldownSeconds: form.observer.cooldownSeconds,
			hourlyBudget: form.observer.hourlyBudget,
			criteria: {
				instructions: form.observer.criteria.instructions.trim(),
				focusTopics: form.observer.criteria.focusTopics.map((item) => item.trim()).filter(Boolean),
				ignoreTopics: form.observer.criteria.ignoreTopics.map((item) => item.trim()).filter(Boolean)
			}
		},
		groups: form.groups.map((group) => ({
			chatId: group.chatId.trim(),
			name: group.name.trim(),
			enabled: group.enabled,
			directEnabled: group.directEnabled,
			publicGroupChatEnabled: group.publicGroupChatEnabled,
			passiveGroupEnabled: group.passiveGroupEnabled,
			passiveIntervalSeconds: group.passiveIntervalSeconds.trim(),
			passiveMessageCount: group.passiveMessageCount.trim(),
			passiveTicketPolicy: group.passiveTicketPolicy,
			defaultProjectId: group.defaultProjectId.trim(),
			observerInstructions: group.observerInstructions.trim(),
			observerFocusTopics: group.observerFocusTopics.map((item) => item.trim()).filter(Boolean),
			observerIgnoreTopics: group.observerIgnoreTopics.map((item) => item.trim()).filter(Boolean)
		}))
	});
}
function isCredentialAuthError(error) {
	return error instanceof Error && (error.message.includes("channel_auth_failed") || error.message.includes("invalid_channel_token"));
}
function ChatDetail(t0) {
	const $ = (0, react_compiler_runtime.c)(275);
	const { kind } = t0;
	const { t } = useTranslation();
	const client = (0, _tanstack_react_query.useQueryClient)();
	const id = (0, react.useId)();
	let t1;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t1 = {
			queryKey: keys.channel,
			queryFn: _temp$36,
			refetchInterval: 8e3,
			staleTime: 0,
			gcTime: 0,
			refetchOnMount: "always"
		};
		$[0] = t1;
	} else t1 = $[0];
	const channels = (0, _tanstack_react_query.useQuery)(t1);
	const channel = channels.data?.find((item) => item.id === kind);
	const hasCredential = Boolean(channel?.hasCredential);
	let t2;
	if ($[1] !== hasCredential) {
		t2 = {
			queryKey: keys.project,
			queryFn: _temp2$25,
			enabled: hasCredential
		};
		$[1] = hasCredential;
		$[2] = t2;
	} else t2 = $[2];
	const projects = (0, _tanstack_react_query.useQuery)(t2);
	let t3;
	if ($[3] !== kind) {
		t3 = keys.chatMembers(kind);
		$[3] = kind;
		$[4] = t3;
	} else t3 = $[4];
	let t4;
	if ($[5] !== kind) {
		t4 = () => getApiSupermeshChatMember({ channel: kind });
		$[5] = kind;
		$[6] = t4;
	} else t4 = $[6];
	let t5;
	if ($[7] !== hasCredential || $[8] !== t3 || $[9] !== t4) {
		t5 = {
			queryKey: t3,
			queryFn: t4,
			enabled: hasCredential,
			refetchInterval: 8e3
		};
		$[7] = hasCredential;
		$[8] = t3;
		$[9] = t4;
		$[10] = t5;
	} else t5 = $[10];
	const membersQuery = (0, _tanstack_react_query.useQuery)(t5);
	let t6;
	if ($[11] !== membersQuery.data?.members) {
		t6 = membersQuery.data?.members ?? [];
		$[11] = membersQuery.data?.members;
		$[12] = t6;
	} else t6 = $[12];
	const knownMembers = t6;
	let t7;
	if ($[13] !== projects.data) {
		t7 = (projects.data ?? []).filter(_temp3$15).map(_temp4$9);
		$[13] = projects.data;
		$[14] = t7;
	} else t7 = $[14];
	const projectOptions = t7;
	const baseline = toFormDraft(channel?.chatConfig);
	const supportsQrBind = Boolean(channel?.capabilities?.includes("qr_bind") || kind === "qq");
	const [bindMethod, setBindMethod] = (0, react.useState)(kind === "qq" ? "qr" : "manual");
	const [editingCredentials, setEditingCredentials] = (0, react.useState)(false);
	const [appIdDraft, setAppIdDraft] = (0, react.useState)(null);
	const [appSecret, setAppSecret] = (0, react.useState)("");
	const [formDraft, setFormDraft] = (0, react.useState)(null);
	const [policyMenuOpen, setPolicyMenuOpen] = (0, react.useState)(false);
	const [confirmingDelete, setConfirmingDelete] = (0, react.useState)(false);
	const [notice, setNotice] = (0, react.useState)(null);
	const [errorMessage, setErrorMessage] = (0, react.useState)(null);
	let t8;
	if ($[15] !== kind) {
		t8 = (body) => putApiSupermeshChannelIdConfiguration({ id: kind }, body);
		$[15] = kind;
		$[16] = t8;
	} else t8 = $[16];
	let t9;
	if ($[17] !== client || $[18] !== kind) {
		t9 = () => Promise.all([client.invalidateQueries({ queryKey: keys.channel }), client.invalidateQueries({ queryKey: keys.chatMembers(kind) })]);
		$[17] = client;
		$[18] = kind;
		$[19] = t9;
	} else t9 = $[19];
	let t10;
	if ($[20] !== t8 || $[21] !== t9) {
		t10 = {
			mutationFn: t8,
			onSettled: t9
		};
		$[20] = t8;
		$[21] = t9;
		$[22] = t10;
	} else t10 = $[22];
	const saveMutation = (0, _tanstack_react_query.useMutation)(t10);
	let t11;
	if ($[23] !== kind) {
		t11 = () => deleteApiSupermeshChannelIdCredential({ id: kind });
		$[23] = kind;
		$[24] = t11;
	} else t11 = $[24];
	let t12;
	if ($[25] !== client) {
		t12 = () => client.invalidateQueries({ queryKey: keys.channel });
		$[25] = client;
		$[26] = t12;
	} else t12 = $[26];
	let t13;
	if ($[27] !== t11 || $[28] !== t12) {
		t13 = {
			mutationFn: t11,
			onSettled: t12
		};
		$[27] = t11;
		$[28] = t12;
		$[29] = t13;
	} else t13 = $[29];
	const clearMutation = (0, _tanstack_react_query.useMutation)(t13);
	const effectiveMethod = supportsQrBind ? bindMethod : "manual";
	const effectiveAppId = appIdDraft ?? channel?.appId ?? "";
	const effectiveForm = formDraft ?? baseline;
	const appIdChanged = appIdDraft !== null && appIdDraft.trim() !== (channel?.appId ?? "").trim();
	let t14;
	if ($[30] !== appSecret) {
		t14 = appSecret.trim();
		$[30] = appSecret;
		$[31] = t14;
	} else t14 = $[31];
	const secretEntered = t14.length > 0;
	const credentialsDirty = appIdChanged || secretEntered;
	const credentialsValid = !credentialsDirty || Boolean(effectiveAppId.trim()) && (hasCredential || secretEntered);
	const intervalValid = isWholeNumberInRange(effectiveForm.passiveIntervalSeconds, MAX_CHAT_INTERVAL_SECONDS);
	const countValid = isWholeNumberInRange(effectiveForm.passiveMessageCount, MAX_CHAT_MESSAGE_COUNT);
	const personaValid = effectiveForm.chatPersona.trim().length <= MAX_CHAT_PERSONA_LENGTH;
	const quietValid = isWholeNumberInRange(effectiveForm.observer.quietSeconds, MAX_OBSERVER_QUIET_SECONDS);
	const forceCountValid = isWholeNumberInRange(effectiveForm.observer.forceMessageCount, MAX_OBSERVER_FORCE_MESSAGE_COUNT);
	const forceWaitValid = isWholeNumberInRange(effectiveForm.observer.forceWaitSeconds, MAX_OBSERVER_FORCE_WAIT_SECONDS);
	const cooldownValid = isWholeNumberInRange(effectiveForm.observer.cooldownSeconds, MAX_OBSERVER_COOLDOWN_SECONDS);
	const budgetValid = isWholeNumberInRange(effectiveForm.observer.hourlyBudget, MAX_OBSERVER_HOURLY_BUDGET);
	const instructionsValid = effectiveForm.observer.criteria.instructions.trim().length <= MAX_OBSERVER_INSTRUCTIONS_LENGTH;
	const observerTopicsValid = isTopicListValid(effectiveForm.observer.criteria.focusTopics) && isTopicListValid(effectiveForm.observer.criteria.ignoreTopics);
	const observerValid = quietValid && forceCountValid && forceWaitValid && cooldownValid && budgetValid && instructionsValid && observerTopicsValid;
	const groupsValid = areGroupDraftsValid(effectiveForm.groups);
	const bindingsValid = areBindingDraftsValid(effectiveForm.bindings);
	const effectiveBindings = fromBindingDrafts(effectiveForm.bindings);
	const configDirty = formDraft !== null && serializeDraftSignature(formDraft) !== serializeDraftSignature(baseline);
	const dirty = credentialsDirty || configDirty;
	const formValid = credentialsValid && intervalValid && countValid && personaValid && observerValid && bindingsValid && groupsValid;
	const busy = saveMutation.isPending || clearMutation.isPending;
	const editForm = (patch) => {
		setFormDraft((prev) => ({
			...prev ?? baseline,
			...patch
		}));
		setNotice(null);
		setErrorMessage(null);
	};
	const editObserver = (patch_0) => {
		setFormDraft((prev_0) => {
			const current = prev_0 ?? baseline;
			return {
				...current,
				observer: {
					...current.observer,
					...patch_0
				}
			};
		});
		setNotice(null);
		setErrorMessage(null);
	};
	const editObserverCriteria = (patch_1) => {
		setFormDraft((prev_1) => {
			const current_0 = prev_1 ?? baseline;
			return {
				...current_0,
				observer: {
					...current_0.observer,
					criteria: {
						...current_0.observer.criteria,
						...patch_1
					}
				}
			};
		});
		setNotice(null);
		setErrorMessage(null);
	};
	let t15;
	if ($[32] !== setAppIdDraft || $[33] !== setAppSecret || $[34] !== setErrorMessage || $[35] !== setNotice) {
		t15 = () => {
			setAppIdDraft(null);
			setAppSecret("");
			setFormDraft(null);
			setNotice(null);
			setErrorMessage(null);
		};
		$[32] = setAppIdDraft;
		$[33] = setAppSecret;
		$[34] = setErrorMessage;
		$[35] = setNotice;
		$[36] = t15;
	} else t15 = $[36];
	const discardDraft = t15;
	let t16;
	if ($[37] !== busy || $[38] !== hasCredential || $[39] !== saveMutation || $[40] !== setErrorMessage || $[41] !== setNotice || $[42] !== t) {
		t16 = (nextEnabled) => {
			if (!hasCredential || busy) return;
			setNotice(null);
			setErrorMessage(null);
			saveMutation.mutate({ enabled: nextEnabled }, { onError: (error) => {
				setErrorMessage(error instanceof Error ? error.message : t("channelSaveFailed"));
			} });
		};
		$[37] = busy;
		$[38] = hasCredential;
		$[39] = saveMutation;
		$[40] = setErrorMessage;
		$[41] = setNotice;
		$[42] = t;
		$[43] = t16;
	} else t16 = $[43];
	const handleToggleEnabled = t16;
	const handleSave = (scope) => {
		if (!channel || busy) return;
		setNotice(null);
		setErrorMessage(null);
		const body_0 = {};
		if (credentialsDirty) {
			if (!credentialsValid) {
				setErrorMessage(t("channelChatCredentialBothRequired"));
				return;
			}
			body_0.appId = effectiveAppId.trim();
			if (secretEntered) body_0.appSecret = appSecret.trim();
			if (!hasCredential) body_0.enabled = true;
		}
		if (scope === "all" && configDirty) {
			if (!intervalValid || !countValid) {
				setErrorMessage(t("channelChatThresholdInvalid"));
				return;
			}
			if (!personaValid) {
				setErrorMessage(t("channelChatPersonaInvalid"));
				return;
			}
			if (!observerValid) {
				setErrorMessage(t("channelChatObserverInvalid"));
				return;
			}
			if (!bindingsValid) {
				setErrorMessage(t("channelChatBindingInvalid"));
				return;
			}
			if (!groupsValid) {
				setErrorMessage(t("channelChatGroupInvalid"));
				return;
			}
			const trimmedPersona = effectiveForm.chatPersona.trim();
			body_0.chatConfig = {
				directEnabled: effectiveForm.directEnabled,
				publicGroupChatEnabled: effectiveForm.publicGroupChatEnabled,
				chatPersona: trimmedPersona,
				passiveGroupEnabled: effectiveForm.passiveGroupEnabled,
				passiveIntervalSeconds: effectiveForm.passiveIntervalSeconds,
				passiveMessageCount: effectiveForm.passiveMessageCount,
				passiveTicketPolicy: effectiveForm.passiveTicketPolicy,
				groupListenMode: effectiveForm.groupListenMode,
				groups: fromGroupDrafts(effectiveForm.groups),
				access: {
					allowUsers: effectiveForm.allowUsers.map(_temp5$6).filter(Boolean),
					denyUsers: effectiveForm.denyUsers.map(_temp6$4).filter(Boolean),
					bindings: fromBindingDrafts(effectiveForm.bindings)
				},
				observer: {
					enabled: effectiveForm.observer.enabled,
					quietSeconds: effectiveForm.observer.quietSeconds,
					forceMessageCount: effectiveForm.observer.forceMessageCount,
					forceWaitSeconds: effectiveForm.observer.forceWaitSeconds,
					cooldownSeconds: effectiveForm.observer.cooldownSeconds,
					hourlyBudget: effectiveForm.observer.hourlyBudget,
					criteria: {
						instructions: effectiveForm.observer.criteria.instructions.trim(),
						focusTopics: effectiveForm.observer.criteria.focusTopics.map(_temp7$4).filter(Boolean),
						ignoreTopics: effectiveForm.observer.criteria.ignoreTopics.map(_temp8$2).filter(Boolean)
					}
				}
			};
		}
		if (Object.keys(body_0).length === 0) return;
		saveMutation.mutate(body_0, {
			onSuccess: () => {
				setAppIdDraft(null);
				setAppSecret("");
				setEditingCredentials(false);
				if (scope === "all") setFormDraft(null);
				setNotice(t("channelSaved"));
			},
			onError: (error_0) => {
				setErrorMessage(isCredentialAuthError(error_0) ? t("channelChatAuthRejected") : t("channelSaveFailed"));
			}
		});
	};
	let t17;
	if ($[44] !== clearMutation || $[45] !== hasCredential || $[46] !== setAppIdDraft || $[47] !== setAppSecret || $[48] !== setConfirmingDelete || $[49] !== setEditingCredentials || $[50] !== setErrorMessage || $[51] !== setNotice || $[52] !== t) {
		t17 = () => {
			if (!hasCredential || clearMutation.isPending) return;
			setNotice(null);
			setErrorMessage(null);
			clearMutation.mutate(void 0, {
				onSuccess: () => {
					setConfirmingDelete(false);
					setEditingCredentials(false);
					setAppIdDraft(null);
					setAppSecret("");
				},
				onError: () => {
					setConfirmingDelete(false);
					setErrorMessage(t("channelDeleteFailed"));
				}
			});
		};
		$[44] = clearMutation;
		$[45] = hasCredential;
		$[46] = setAppIdDraft;
		$[47] = setAppSecret;
		$[48] = setConfirmingDelete;
		$[49] = setEditingCredentials;
		$[50] = setErrorMessage;
		$[51] = setNotice;
		$[52] = t;
		$[53] = t17;
	} else t17 = $[53];
	const handleClearCredentials = t17;
	const statusMap = {
		connected: {
			dot: "done",
			tone: "success",
			label: "channelChatStatusConnected"
		},
		connecting: {
			dot: "ongoing",
			tone: "info",
			label: "channelChatStatusConnecting"
		},
		error: {
			dot: "error",
			tone: "danger",
			label: "channelChatStatusError"
		},
		disconnected: {
			dot: "idle",
			tone: "quiet",
			label: "channelChatStatusDisconnected"
		}
	}[channel?.connectionStatus ?? "disconnected"];
	const Icon = kind === "feishu" ? FeishuIcon : QQIcon;
	const defaultName = kind === "feishu" ? "飞书" : "QQ";
	const botAccount = channel?.accounts.find(_temp9$1)?.name;
	let t18;
	if ($[54] !== t) {
		t18 = t("channelChatMethodQr");
		$[54] = t;
		$[55] = t18;
	} else t18 = $[55];
	const t19 = `${id}-method-qr`;
	const t20 = `${id}-method-panel`;
	let t21;
	if ($[56] !== t18 || $[57] !== t19 || $[58] !== t20) {
		t21 = {
			value: "qr",
			label: t18,
			id: t19,
			panelId: t20
		};
		$[56] = t18;
		$[57] = t19;
		$[58] = t20;
		$[59] = t21;
	} else t21 = $[59];
	let t22;
	if ($[60] !== t) {
		t22 = t("channelChatMethodManual");
		$[60] = t;
		$[61] = t22;
	} else t22 = $[61];
	const t23 = `${id}-method-manual`;
	const t24 = `${id}-method-panel`;
	let t25;
	if ($[62] !== t22 || $[63] !== t23 || $[64] !== t24) {
		t25 = {
			value: "manual",
			label: t22,
			id: t23,
			panelId: t24
		};
		$[62] = t22;
		$[63] = t23;
		$[64] = t24;
		$[65] = t25;
	} else t25 = $[65];
	let t26;
	if ($[66] !== t21 || $[67] !== t25) {
		t26 = [t21, t25];
		$[66] = t21;
		$[67] = t25;
		$[68] = t26;
	} else t26 = $[68];
	const methodTabs = t26;
	let t27;
	if ($[69] !== t) {
		t27 = t("channelChatPolicyRequireApproval");
		$[69] = t;
		$[70] = t27;
	} else t27 = $[70];
	let t28;
	if ($[71] !== t27) {
		t28 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "text-[13px] leading-[18px] font-normal text-(--dsw-alias-label-primary)",
			children: t27
		});
		$[71] = t27;
		$[72] = t28;
	} else t28 = $[72];
	let t29;
	if ($[73] !== t) {
		t29 = t("channelChatPolicyRequireApprovalDesc");
		$[73] = t;
		$[74] = t29;
	} else t29 = $[74];
	let t30;
	if ($[75] !== t29) {
		t30 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "text-[11px] leading-4 whitespace-normal text-(--dsw-alias-label-tertiary)",
			children: t29
		});
		$[75] = t29;
		$[76] = t30;
	} else t30 = $[76];
	let t31;
	if ($[77] !== t28 || $[78] !== t30) {
		t31 = {
			id: "require_approval",
			label: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				className: "flex max-w-72 flex-col gap-0.5 py-0.5",
				children: [t28, t30]
			})
		};
		$[77] = t28;
		$[78] = t30;
		$[79] = t31;
	} else t31 = $[79];
	let t32;
	if ($[80] !== t) {
		t32 = t("channelChatPolicyAutoCreate");
		$[80] = t;
		$[81] = t32;
	} else t32 = $[81];
	let t33;
	if ($[82] !== t32) {
		t33 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "text-[13px] leading-[18px] font-normal text-(--dsw-alias-label-primary)",
			children: t32
		});
		$[82] = t32;
		$[83] = t33;
	} else t33 = $[83];
	let t34;
	if ($[84] !== t) {
		t34 = t("channelChatPolicyAutoCreateDesc");
		$[84] = t;
		$[85] = t34;
	} else t34 = $[85];
	let t35;
	if ($[86] !== t34) {
		t35 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "text-[11px] leading-4 whitespace-normal text-(--dsw-alias-label-tertiary)",
			children: t34
		});
		$[86] = t34;
		$[87] = t35;
	} else t35 = $[87];
	let t36;
	if ($[88] !== t33 || $[89] !== t35) {
		t36 = {
			id: "auto_create",
			label: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				className: "flex max-w-72 flex-col gap-0.5 py-0.5",
				children: [t33, t35]
			})
		};
		$[88] = t33;
		$[89] = t35;
		$[90] = t36;
	} else t36 = $[90];
	let t37;
	if ($[91] !== t31 || $[92] !== t36) {
		t37 = [t31, t36];
		$[91] = t31;
		$[92] = t36;
		$[93] = t37;
	} else t37 = $[93];
	const policyItems = t37;
	let t38;
	if ($[94] !== t) {
		t38 = t("channelChatGroupListenAll");
		$[94] = t;
		$[95] = t38;
	} else t38 = $[95];
	const t39 = `${id}-listen-all`;
	const t40 = `${id}-listen-panel`;
	let t41;
	if ($[96] !== t38 || $[97] !== t39 || $[98] !== t40) {
		t41 = {
			value: "all",
			label: t38,
			id: t39,
			panelId: t40
		};
		$[96] = t38;
		$[97] = t39;
		$[98] = t40;
		$[99] = t41;
	} else t41 = $[99];
	let t42;
	if ($[100] !== t) {
		t42 = t("channelChatGroupListenAllowlist");
		$[100] = t;
		$[101] = t42;
	} else t42 = $[101];
	const t43 = `${id}-listen-allowlist`;
	const t44 = `${id}-listen-panel`;
	let t45;
	if ($[102] !== t42 || $[103] !== t43 || $[104] !== t44) {
		t45 = {
			value: "allowlist",
			label: t42,
			id: t43,
			panelId: t44
		};
		$[102] = t42;
		$[103] = t43;
		$[104] = t44;
		$[105] = t45;
	} else t45 = $[105];
	let t46;
	if ($[106] !== t41 || $[107] !== t45) {
		t46 = [t41, t45];
		$[106] = t41;
		$[107] = t45;
		$[108] = t46;
	} else t46 = $[108];
	const listenModeTabs = t46;
	const lastDrop = channel?.lastDrop;
	const lastDropActor = lastDrop ? lastDrop.senderId && lastDrop.senderId !== lastDrop.actor ? `${lastDrop.actor} (${lastDrop.senderId})` : lastDrop.actor : "";
	const lastDropText = lastDrop ? lastDrop.reason === "user_denied" ? t("channelChatLastDropDenied", {
		actor: lastDropActor,
		time: new Date(lastDrop.at).toLocaleString()
	}) : lastDrop.reason === "user_not_allowed" ? t("channelChatLastDropNotAllowed", {
		actor: lastDropActor,
		time: new Date(lastDrop.at).toLocaleString()
	}) : lastDrop.reason === "not_administrator" ? t("channelLastDropNotAdministrator", {
		actor: lastDropActor,
		time: new Date(lastDrop.at).toLocaleString()
	}) : t("channelChatLastDropGeneric", {
		actor: lastDropActor,
		reason: lastDrop.reason,
		time: new Date(lastDrop.at).toLocaleString()
	}) : null;
	const lastDropBoundAccount = lastDrop?.senderId ? effectiveBindings.find((binding) => binding.userIds.some((userId) => userId.toLowerCase() === lastDrop.senderId.toLowerCase()))?.account : void 0;
	const canQuickAllowLastDrop = Boolean(hasCredential && lastDrop?.reason === "user_not_allowed" && lastDrop.senderId && !effectiveForm.allowUsers.some((item_5) => item_5.trim().toLowerCase() === lastDrop.senderId.toLowerCase()) && (!lastDropBoundAccount || !effectiveForm.allowUsers.some((item_4) => item_4.trim().toLowerCase() === lastDropBoundAccount.toLowerCase())));
	const showCredentialForm = !hasCredential || editingCredentials;
	const t47 = `${id}-app-id`;
	let t48;
	if ($[109] !== t) {
		t48 = t("channelChatAppId");
		$[109] = t;
		$[110] = t48;
	} else t48 = $[110];
	let t49;
	if ($[111] !== t47 || $[112] !== t48) {
		t49 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
			htmlFor: t47,
			className: "text-xs font-medium text-(--dsw-alias-label-primary)",
			children: t48
		});
		$[111] = t47;
		$[112] = t48;
		$[113] = t49;
	} else t49 = $[113];
	let t50;
	if ($[114] !== setAppIdDraft || $[115] !== setErrorMessage || $[116] !== setNotice) {
		t50 = (event) => {
			setAppIdDraft(event.target.value);
			setNotice(null);
			setErrorMessage(null);
		};
		$[114] = setAppIdDraft;
		$[115] = setErrorMessage;
		$[116] = setNotice;
		$[117] = t50;
	} else t50 = $[117];
	const t51 = `${id}-app-secret`;
	let t52;
	if ($[118] !== t) {
		t52 = t("channelChatAppSecret");
		$[118] = t;
		$[119] = t52;
	} else t52 = $[119];
	let t53;
	if ($[120] !== t51 || $[121] !== t52) {
		t53 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
			htmlFor: t51,
			className: "text-xs font-medium text-(--dsw-alias-label-primary)",
			children: t52
		});
		$[120] = t51;
		$[121] = t52;
		$[122] = t53;
	} else t53 = $[122];
	const t54 = `${id}-app-secret`;
	const t55 = !channel || busy;
	const t56 = hasCredential ? "channelChatSecretSavedPlaceholder" : "channelChatSecretPlaceholder";
	let t57;
	if ($[123] !== t || $[124] !== t56) {
		t57 = t(t56);
		$[123] = t;
		$[124] = t56;
		$[125] = t57;
	} else t57 = $[125];
	const t58 = `${id}-cred-help`;
	let t59;
	if ($[126] !== setAppSecret || $[127] !== setErrorMessage || $[128] !== setNotice) {
		t59 = (event_0) => {
			setAppSecret(event_0.target.value);
			setNotice(null);
			setErrorMessage(null);
		};
		$[126] = setAppSecret;
		$[127] = setErrorMessage;
		$[128] = setNotice;
		$[129] = t59;
	} else t59 = $[129];
	let t60;
	if ($[130] !== appSecret || $[131] !== t54 || $[132] !== t55 || $[133] !== t57 || $[134] !== t58 || $[135] !== t59) {
		t60 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
			id: t54,
			type: "password",
			value: appSecret,
			disabled: t55,
			placeholder: t57,
			autoComplete: "new-password",
			maxLength: 2048,
			"aria-describedby": t58,
			className: "!text-xs",
			onChange: t59
		});
		$[130] = appSecret;
		$[131] = t54;
		$[132] = t55;
		$[133] = t57;
		$[134] = t58;
		$[135] = t59;
		$[136] = t60;
	} else t60 = $[136];
	let t61;
	if ($[137] !== t53 || $[138] !== t60) {
		t61 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-col gap-1.5",
			children: [t53, t60]
		});
		$[137] = t53;
		$[138] = t60;
		$[139] = t61;
	} else t61 = $[139];
	const t62 = `${id}-cred-help`;
	let t63;
	if ($[140] !== t) {
		t63 = t("channelChatCredentialHelp");
		$[140] = t;
		$[141] = t63;
	} else t63 = $[141];
	let t64;
	if ($[142] !== t62 || $[143] !== t63) {
		t64 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			id: t62,
			className: "m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)",
			children: t63
		});
		$[142] = t62;
		$[143] = t63;
		$[144] = t64;
	} else t64 = $[144];
	const t65 = !channel || busy || !credentialsDirty || !credentialsValid;
	let t66;
	if ($[145] !== handleSave) {
		t66 = () => handleSave("credentials");
		$[145] = handleSave;
		$[146] = t66;
	} else t66 = $[146];
	const t67 = saveMutation.isPending && credentialsDirty && !configDirty ? "channelSaving" : hasCredential ? "channelChatSaveCredentials" : "channelChatSaveAndConnect";
	let t68;
	if ($[147] !== t || $[148] !== t67) {
		t68 = t(t67);
		$[147] = t;
		$[148] = t67;
		$[149] = t68;
	} else t68 = $[149];
	let t69;
	if ($[150] !== t65 || $[151] !== t66 || $[152] !== t68) {
		t69 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
			size: "sm",
			variant: "primary",
			disabled: t65,
			onClick: t66,
			children: t68
		});
		$[150] = t65;
		$[151] = t66;
		$[152] = t68;
		$[153] = t69;
	} else t69 = $[153];
	let t70;
	if ($[154] !== t64 || $[155] !== t69) {
		t70 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-wrap items-center justify-between gap-2",
			children: [t64, t69]
		});
		$[154] = t64;
		$[155] = t69;
		$[156] = t70;
	} else t70 = $[156];
	const manualCredentialFields = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: "flex flex-col gap-3",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "grid gap-3 @min-[540px]:grid-cols-2",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "flex flex-col gap-1.5",
				children: [t49, /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
					id: `${id}-app-id`,
					value: effectiveAppId,
					disabled: !channel || busy,
					placeholder: kind === "feishu" ? "cli_xxxxxxxxxxxxxxxx" : "1020xxxxxxxx",
					autoComplete: "off",
					spellCheck: false,
					maxLength: 512,
					className: "font-mono !text-xs",
					onChange: t50
				})]
			}), t61]
		}), t70]
	});
	let t71;
	if ($[157] !== Icon) {
		t71 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Icon, {
			width: 27,
			height: 27
		});
		$[157] = Icon;
		$[158] = t71;
	} else t71 = $[158];
	const t72 = kind === "feishu" ? "channelFeishuAvailability" : "channelQqAvailability";
	let t73;
	if ($[159] !== t || $[160] !== t72) {
		t73 = t(t72);
		$[159] = t;
		$[160] = t72;
		$[161] = t73;
	} else t73 = $[161];
	let t74;
	if ($[162] !== t73) {
		t74 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "m-0 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-4 py-3 text-xs leading-5 text-(--dsw-alias-label-secondary)",
			children: t73
		});
		$[162] = t73;
		$[163] = t74;
	} else t74 = $[163];
	let t75;
	if ($[164] !== channels.isLoading || $[165] !== t) {
		t75 = channels.isLoading && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "status",
			className: "m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)",
			children: t("channelLoading")
		});
		$[164] = channels.isLoading;
		$[165] = t;
		$[166] = t75;
	} else t75 = $[166];
	let t76;
	if ($[167] !== channels.error || $[168] !== t) {
		t76 = channels.error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			className: "m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)",
			children: t("channelLoadFailed", { error: channels.error.message })
		});
		$[167] = channels.error;
		$[168] = t;
		$[169] = t76;
	} else t76 = $[169];
	let t77;
	if ($[170] !== hasCredential || $[171] !== notice) {
		t77 = !hasCredential && notice && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "status",
			className: "m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)",
			children: notice
		});
		$[170] = hasCredential;
		$[171] = notice;
		$[172] = t77;
	} else t77 = $[172];
	let t78;
	if ($[173] !== errorMessage || $[174] !== hasCredential) {
		t78 = !hasCredential && errorMessage && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			className: "m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)",
			children: errorMessage
		});
		$[173] = errorMessage;
		$[174] = hasCredential;
		$[175] = t78;
	} else t78 = $[175];
	const t79 = "grid min-w-0 items-start gap-4 @min-[780px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]";
	const t80 = "flex min-w-0 flex-col gap-4";
	const T0 = Section$1;
	const t81 = hasCredential ? "channelChatConnectionTitle" : "channelChatOnboardingTitle";
	let t82;
	if ($[176] !== t || $[177] !== t81) {
		t82 = t(t81);
		$[176] = t;
		$[177] = t81;
		$[178] = t82;
	} else t82 = $[178];
	const t83 = hasCredential ? "channelChatConnectionDescription" : "channelChatOnboardingDescription";
	let t84;
	if ($[179] !== t || $[180] !== t83) {
		t84 = t(t83);
		$[179] = t;
		$[180] = t83;
		$[181] = t84;
	} else t84 = $[181];
	const t85 = hasCredential && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: "flex flex-wrap items-center justify-between gap-3 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-3.5 py-2.5",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex min-w-0 flex-col gap-0.5",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				className: "inline-flex flex-wrap items-center gap-2 text-xs font-medium text-(--dsw-alias-label-primary)",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.StateDot, {
						state: statusMap.dot,
						size: statusMap.dot === "ongoing" ? 12 : 8
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t(statusMap.label) }),
					botAccount && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "font-normal text-(--dsw-alias-label-secondary)",
						children: `· ${t("channelChatBotIdentity", { name: botAccount })}`
					}),
					channel?.appId && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "font-mono text-[11px] font-normal text-(--dsw-alias-label-tertiary)",
						children: `(${channel.appId})`
					})
				]
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "text-[11px] leading-4 text-(--dsw-alias-label-tertiary)",
				children: t("channelChatEnableSwitchHelp")
			})]
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
			size: "sm",
			variant: "outline",
			disabled: busy,
			onClick: () => setEditingCredentials(_temp0$1),
			children: t(editingCredentials ? "channelChatHideCredentials" : "channelChatUpdateCredentials")
		})]
	});
	let t86;
	if ($[182] !== hasCredential || $[183] !== kind || $[184] !== t) {
		t86 = !hasCredential && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-3.5 py-3 text-xs leading-5 whitespace-pre-line text-(--dsw-alias-label-secondary)",
			children: t(kind === "feishu" ? "channelFeishuSetupSteps" : "channelQqSetupSteps")
		});
		$[182] = hasCredential;
		$[183] = kind;
		$[184] = t;
		$[185] = t86;
	} else t86 = $[185];
	const t87 = showCredentialForm && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: hasCredential ? "flex flex-col gap-3 border-t border-(--dsw-alias-border-l3) pt-4" : "flex flex-col gap-3",
		children: [supportsQrBind && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "max-w-full overflow-x-auto",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.SegmentedTabs, {
				size: "sm",
				items: methodTabs,
				value: effectiveMethod,
				onChange: setBindMethod,
				label: t("channelChatBindMethod"),
				className: "w-fit"
			})
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			id: `${id}-method-panel`,
			className: "flex flex-col gap-3",
			children: effectiveMethod === "qr" && supportsQrBind ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChatQrBind, {
				kind,
				disabled: !channel || busy,
				primary: !hasCredential,
				onBound: (botName) => {
					setAppIdDraft(null);
					setAppSecret("");
					setEditingCredentials(false);
					setErrorMessage(null);
					setNotice(botName ? t("channelQqQrSucceeded", { name: botName }) : t("channelQqQrSucceededGeneric"));
				}
			}) : manualCredentialFields
		})]
	});
	let t88;
	if ($[186] !== T0 || $[187] !== t82 || $[188] !== t84 || $[189] !== t85 || $[190] !== t86 || $[191] !== t87) {
		t88 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(T0, {
			title: t82,
			description: t84,
			children: [
				t85,
				t86,
				t87
			]
		});
		$[186] = T0;
		$[187] = t82;
		$[188] = t84;
		$[189] = t85;
		$[190] = t86;
		$[191] = t87;
		$[192] = t88;
	} else t88 = $[192];
	let t89;
	if ($[193] !== bindingsValid || $[194] !== budgetValid || $[195] !== busy || $[196] !== channel || $[197] !== cooldownValid || $[198] !== countValid || $[199] !== credentialsValid || $[200] !== dirty || $[201] !== discardDraft || $[202] !== editForm || $[203] !== editObserver || $[204] !== editObserverCriteria || $[205] !== effectiveBindings || $[206] !== effectiveForm || $[207] !== errorMessage || $[208] !== forceCountValid || $[209] !== forceWaitValid || $[210] !== formValid || $[211] !== handleSave || $[212] !== hasCredential || $[213] !== id || $[214] !== instructionsValid || $[215] !== intervalValid || $[216] !== kind || $[217] !== knownMembers || $[218] !== listenModeTabs || $[219] !== notice || $[220] !== observerValid || $[221] !== personaValid || $[222] !== policyItems || $[223] !== policyMenuOpen || $[224] !== projectOptions || $[225] !== quietValid || $[226] !== saveMutation.isPending || $[227] !== setPolicyMenuOpen || $[228] !== t) {
		t89 = hasCredential && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Section$1, {
				title: t("channelChatTriggerTitle"),
				description: t("channelChatTriggerDescription"),
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "flex items-center justify-between gap-4",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "min-w-0",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", {
								className: "m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)",
								children: t("channelChatDirectEnabled")
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: "m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)",
								children: t("channelChatDirectEnabledHelp")
							})]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Switch, {
							checked: effectiveForm.directEnabled,
							disabled: !channel || busy,
							label: t("channelChatDirectEnabled"),
							onChange: (directEnabled) => editForm({ directEnabled })
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "flex items-center justify-between gap-4 border-t border-(--dsw-alias-border-l3) pt-4",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "min-w-0",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", {
								className: "m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)",
								children: t("channelChatPublicGroupChat")
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: "m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)",
								children: t("channelChatPublicGroupChatHelp")
							})]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Switch, {
							checked: effectiveForm.publicGroupChatEnabled,
							disabled: !channel || busy,
							label: t("channelChatPublicGroupChat"),
							onChange: (publicGroupChatEnabled) => editForm({ publicGroupChatEnabled })
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "flex flex-col gap-1.5 border-t border-(--dsw-alias-border-l3) pt-4",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
								htmlFor: `${id}-chat-persona`,
								className: "text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)",
								children: t("channelChatPersona")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
								id: `${id}-chat-persona`,
								rows: 3,
								maxLength: 2e3,
								disabled: !channel || busy,
								"aria-invalid": !personaValid,
								"aria-describedby": `${id}-chat-persona-help`,
								placeholder: t("channelChatPersonaPlaceholder"),
								value: effectiveForm.chatPersona,
								onChange: (event_1) => editForm({ chatPersona: event_1.target.value }),
								className: "min-h-[68px] w-full resize-y rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-2.5 py-2 font-[inherit] text-xs leading-5 text-(--dsw-alias-label-primary) outline-none transition-colors placeholder:text-(--dsw-alias-label-dimmed) focus:border-(--dsw-alias-state-business-primary) aria-[invalid=true]:border-(--dsw-alias-state-error-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)"
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								id: `${id}-chat-persona-help`,
								className: "m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)",
								children: t("channelChatPersonaHelp")
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "flex items-center justify-between gap-4 border-t border-(--dsw-alias-border-l3) pt-4",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "min-w-0",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", {
								className: "m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)",
								children: t("channelChatPassiveEnabled")
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: "m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)",
								children: t("channelChatPassiveEnabledHelp")
							})]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Switch, {
							checked: effectiveForm.passiveGroupEnabled,
							disabled: !channel || busy,
							label: t("channelChatPassiveEnabled"),
							onChange: (passiveGroupEnabled) => editForm({ passiveGroupEnabled })
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "grid gap-3 border-t border-(--dsw-alias-border-l3) pt-4 @min-[540px]:grid-cols-2",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "flex flex-col gap-1.5",
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
									htmlFor: `${id}-passive-interval`,
									className: "text-xs font-medium text-(--dsw-alias-label-primary)",
									children: `${t("channelChatPassiveInterval")} (${t("settingSecondsUnit")})`
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
									id: `${id}-passive-interval`,
									type: "number",
									min: 0,
									max: 86400,
									step: 1,
									disabled: !channel || busy,
									"aria-invalid": !intervalValid,
									"aria-describedby": `${id}-passive-interval-help`,
									value: Number.isFinite(effectiveForm.passiveIntervalSeconds) ? String(effectiveForm.passiveIntervalSeconds) : "",
									className: "tabular-nums !text-xs",
									onChange: (event_2) => editForm({ passiveIntervalSeconds: event_2.target.value === "" ? NaN : Number(event_2.target.value) })
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									id: `${id}-passive-interval-help`,
									className: "m-0 text-[11px] leading-4 text-(--dsw-alias-label-secondary)",
									children: t("channelChatPassiveIntervalHelp")
								})
							]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "flex flex-col gap-1.5",
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
									htmlFor: `${id}-passive-count`,
									className: "text-xs font-medium text-(--dsw-alias-label-primary)",
									children: `${t("channelChatPassiveCount")} (${t("channelChatMessagesUnit")})`
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
									id: `${id}-passive-count`,
									type: "number",
									min: 0,
									max: 1e3,
									step: 1,
									disabled: !channel || busy,
									"aria-invalid": !countValid,
									"aria-describedby": `${id}-passive-count-help`,
									value: Number.isFinite(effectiveForm.passiveMessageCount) ? String(effectiveForm.passiveMessageCount) : "",
									className: "tabular-nums !text-xs",
									onChange: (event_3) => editForm({ passiveMessageCount: event_3.target.value === "" ? NaN : Number(event_3.target.value) })
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									id: `${id}-passive-count-help`,
									className: "m-0 text-[11px] leading-4 text-(--dsw-alias-label-secondary)",
									children: t("channelChatPassiveCountHelp")
								})
							]
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center justify-between gap-4 border-t border-(--dsw-alias-border-l3) pt-4",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "min-w-0 flex-1 basis-52",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", {
								className: "m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)",
								children: t("channelChatTicketPolicy")
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: "m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)",
								children: t("channelChatTicketPolicyHelp")
							})]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Menu, {
							open: policyMenuOpen,
							onClose: () => setPolicyMenuOpen(false),
							items: policyItems,
							selectedId: effectiveForm.passiveTicketPolicy,
							onSelect: (selected) => {
								setPolicyMenuOpen(false);
								editForm({ passiveTicketPolicy: selected });
							},
							align: "end",
							side: "bottom",
							portal: true,
							anchor: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
								type: "button",
								disabled: !channel || busy,
								"aria-haspopup": "menu",
								"aria-expanded": policyMenuOpen,
								"aria-label": t("channelChatTicketPolicy"),
								onClick: () => setPolicyMenuOpen(_temp1$1),
								className: "inline-flex h-8 min-w-0 cursor-pointer items-center gap-1.5 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2) pr-2 pl-2.5 text-xs leading-4 font-normal text-(--dsw-alias-label-primary) outline-none transition-colors hover:bg-(--dsw-alias-interactive-bg-hover) aria-[expanded=true]:bg-(--dsw-alias-interactive-bg-hover) focus-visible:ring-2 focus-visible:ring-(--dsw-alias-state-business-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "truncate",
									children: t(effectiveForm.passiveTicketPolicy === "auto_create" ? "channelChatPolicyAutoCreate" : "channelChatPolicyRequireApproval")
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconChevronDownOutlineRegular, {
									size: 15,
									className: `flex-none translate-y-[0.5px] text-(--dsw-alias-label-tertiary) transition-transform duration-120 ${policyMenuOpen ? "rotate-180" : ""}`
								})]
							})
						})]
					})
				]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Section$1, {
				title: t("channelChatObserverTitle"),
				description: t("channelChatObserverDescription"),
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "flex items-center justify-between gap-4",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "min-w-0",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", {
								className: "m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)",
								children: t("channelChatObserverEnabled")
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: "m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)",
								children: t("channelChatObserverEnabledHelp")
							})]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Switch, {
							checked: effectiveForm.observer.enabled,
							disabled: !channel || busy,
							label: t("channelChatObserverEnabled"),
							onChange: (enabled) => editObserver({ enabled })
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "grid gap-3 border-t border-(--dsw-alias-border-l3) pt-4 @min-[540px]:grid-cols-2",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "flex flex-col gap-1.5",
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
										htmlFor: `${id}-observer-quiet`,
										className: "text-xs font-medium text-(--dsw-alias-label-primary)",
										children: `${t("channelChatObserverQuietSeconds")} (${t("settingSecondsUnit")})`
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
										id: `${id}-observer-quiet`,
										type: "number",
										min: 0,
										max: 3600,
										step: 1,
										disabled: !channel || busy,
										"aria-invalid": !quietValid,
										"aria-describedby": `${id}-observer-quiet-help`,
										value: Number.isFinite(effectiveForm.observer.quietSeconds) ? String(effectiveForm.observer.quietSeconds) : "",
										className: "tabular-nums !text-xs",
										onChange: (event_4) => editObserver({ quietSeconds: event_4.target.value === "" ? NaN : Number(event_4.target.value) })
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										id: `${id}-observer-quiet-help`,
										className: "m-0 text-[11px] leading-4 text-(--dsw-alias-label-secondary)",
										children: t("channelChatObserverQuietSecondsHelp")
									})
								]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "flex flex-col gap-1.5",
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
										htmlFor: `${id}-observer-force-count`,
										className: "text-xs font-medium text-(--dsw-alias-label-primary)",
										children: `${t("channelChatObserverForceCount")} (${t("channelChatMessagesUnit")})`
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
										id: `${id}-observer-force-count`,
										type: "number",
										min: 0,
										max: 1e3,
										step: 1,
										disabled: !channel || busy,
										"aria-invalid": !forceCountValid,
										"aria-describedby": `${id}-observer-force-count-help`,
										value: Number.isFinite(effectiveForm.observer.forceMessageCount) ? String(effectiveForm.observer.forceMessageCount) : "",
										className: "tabular-nums !text-xs",
										onChange: (event_5) => editObserver({ forceMessageCount: event_5.target.value === "" ? NaN : Number(event_5.target.value) })
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										id: `${id}-observer-force-count-help`,
										className: "m-0 text-[11px] leading-4 text-(--dsw-alias-label-secondary)",
										children: t("channelChatObserverForceCountHelp")
									})
								]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "flex flex-col gap-1.5",
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
										htmlFor: `${id}-observer-force-wait`,
										className: "text-xs font-medium text-(--dsw-alias-label-primary)",
										children: `${t("channelChatObserverForceWait")} (${t("settingSecondsUnit")})`
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
										id: `${id}-observer-force-wait`,
										type: "number",
										min: 0,
										max: 86400,
										step: 1,
										disabled: !channel || busy,
										"aria-invalid": !forceWaitValid,
										"aria-describedby": `${id}-observer-force-wait-help`,
										value: Number.isFinite(effectiveForm.observer.forceWaitSeconds) ? String(effectiveForm.observer.forceWaitSeconds) : "",
										className: "tabular-nums !text-xs",
										onChange: (event_6) => editObserver({ forceWaitSeconds: event_6.target.value === "" ? NaN : Number(event_6.target.value) })
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										id: `${id}-observer-force-wait-help`,
										className: "m-0 text-[11px] leading-4 text-(--dsw-alias-label-secondary)",
										children: t("channelChatObserverForceWaitHelp")
									})
								]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "flex flex-col gap-1.5",
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
										htmlFor: `${id}-observer-cooldown`,
										className: "text-xs font-medium text-(--dsw-alias-label-primary)",
										children: `${t("channelChatObserverCooldown")} (${t("settingSecondsUnit")})`
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
										id: `${id}-observer-cooldown`,
										type: "number",
										min: 0,
										max: 86400,
										step: 1,
										disabled: !channel || busy,
										"aria-invalid": !cooldownValid,
										"aria-describedby": `${id}-observer-cooldown-help`,
										value: Number.isFinite(effectiveForm.observer.cooldownSeconds) ? String(effectiveForm.observer.cooldownSeconds) : "",
										className: "tabular-nums !text-xs",
										onChange: (event_7) => editObserver({ cooldownSeconds: event_7.target.value === "" ? NaN : Number(event_7.target.value) })
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										id: `${id}-observer-cooldown-help`,
										className: "m-0 text-[11px] leading-4 text-(--dsw-alias-label-secondary)",
										children: t("channelChatObserverCooldownHelp")
									})
								]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "flex flex-col gap-1.5 @min-[540px]:col-span-2",
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
										htmlFor: `${id}-observer-budget`,
										className: "text-xs font-medium text-(--dsw-alias-label-primary)",
										children: `${t("channelChatObserverBudget")} (${t("channelChatObserverCallsUnit")})`
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
										id: `${id}-observer-budget`,
										type: "number",
										min: 0,
										max: 1e3,
										step: 1,
										disabled: !channel || busy,
										"aria-invalid": !budgetValid,
										"aria-describedby": `${id}-observer-budget-help`,
										value: Number.isFinite(effectiveForm.observer.hourlyBudget) ? String(effectiveForm.observer.hourlyBudget) : "",
										className: "tabular-nums !text-xs @min-[540px]:max-w-64",
										onChange: (event_8) => editObserver({ hourlyBudget: event_8.target.value === "" ? NaN : Number(event_8.target.value) })
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										id: `${id}-observer-budget-help`,
										className: "m-0 text-[11px] leading-4 text-(--dsw-alias-label-secondary)",
										children: t("channelChatObserverBudgetHelp")
									})
								]
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "flex flex-col gap-3 border-t border-(--dsw-alias-border-l3) pt-4",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "flex flex-col gap-1.5",
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
										htmlFor: `${id}-observer-instructions`,
										className: "text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)",
										children: t("channelChatObserverInstructions")
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
										id: `${id}-observer-instructions`,
										rows: 3,
										maxLength: 2e3,
										disabled: !channel || busy,
										"aria-invalid": !instructionsValid,
										"aria-describedby": `${id}-observer-instructions-help`,
										placeholder: t("channelChatObserverInstructionsPlaceholder"),
										value: effectiveForm.observer.criteria.instructions,
										onChange: (event_9) => editObserverCriteria({ instructions: event_9.target.value }),
										className: "min-h-[68px] w-full resize-y rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-2.5 py-2 font-[inherit] text-xs leading-5 text-(--dsw-alias-label-primary) outline-none transition-colors placeholder:text-(--dsw-alias-label-dimmed) focus:border-(--dsw-alias-state-business-primary) aria-[invalid=true]:border-(--dsw-alias-state-error-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)"
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										id: `${id}-observer-instructions-help`,
										className: "m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)",
										children: t("channelChatObserverInstructionsHelp")
									})
								]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "flex flex-col gap-2 border-t border-(--dsw-alias-border-l3) pt-4",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", {
									className: "m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)",
									children: t("channelChatObserverFocusTopics")
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									id: `${id}-focus-topics-help`,
									className: "m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)",
									children: t("channelChatObserverFocusTopicsHelp")
								})] }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ObserverTopicList, {
									id: `${id}-focus-topics`,
									value: effectiveForm.observer.criteria.focusTopics,
									disabled: !channel || busy,
									describedBy: `${id}-focus-topics-help`,
									onChange: (focusTopics) => editObserverCriteria({ focusTopics })
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "flex flex-col gap-2 border-t border-(--dsw-alias-border-l3) pt-4",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", {
									className: "m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)",
									children: t("channelChatObserverIgnoreTopics")
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									id: `${id}-ignore-topics-help`,
									className: "m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)",
									children: t("channelChatObserverIgnoreTopicsHelp")
								})] }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ObserverTopicList, {
									id: `${id}-ignore-topics`,
									value: effectiveForm.observer.criteria.ignoreTopics,
									disabled: !channel || busy,
									describedBy: `${id}-ignore-topics-help`,
									onChange: (ignoreTopics) => editObserverCriteria({ ignoreTopics })
								})]
							})
						]
					})
				]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Section$1, {
				title: t("channelChatAccessTitle"),
				description: t("channelChatAccessDescription"),
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "flex flex-col gap-2",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)",
								children: t("channelChatGroupListenMode")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "max-w-full overflow-x-auto",
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.SegmentedTabs, {
									size: "sm",
									items: listenModeTabs,
									value: effectiveForm.groupListenMode,
									onChange: (groupListenMode) => editForm({ groupListenMode }),
									label: t("channelChatGroupListenMode"),
									className: "w-fit"
								})
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								id: `${id}-listen-panel`,
								className: "m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)",
								children: t(effectiveForm.groupListenMode === "allowlist" ? "channelChatGroupListenAllowlistHelp" : "channelChatGroupListenAllHelp")
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "flex flex-col gap-2 border-t border-(--dsw-alias-border-l3) pt-4",
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChatUserBindings, {
							rows: effectiveForm.bindings,
							members: knownMembers,
							disabled: !channel || busy,
							onChange: (bindings) => editForm({ bindings })
						})
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "flex flex-col gap-2 border-t border-(--dsw-alias-border-l3) pt-4",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", {
							className: "m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)",
							children: t("channelChatAllowUsers")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							id: `${id}-allow-help`,
							className: "m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)",
							children: t("channelChatAllowUsersHelp")
						})] }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChatUserList, {
							id: `${id}-allow-users`,
							value: effectiveForm.allowUsers,
							disabled: !channel || busy,
							describedBy: `${id}-allow-help`,
							members: knownMembers,
							bindings: effectiveBindings,
							onChange: (allowUsers) => editForm({ allowUsers })
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "flex flex-col gap-2 border-t border-(--dsw-alias-border-l3) pt-4",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", {
							className: "m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)",
							children: t("channelChatDenyUsers")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							id: `${id}-deny-help`,
							className: "m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)",
							children: t("channelChatDenyUsersHelp")
						})] }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChatUserList, {
							id: `${id}-deny-users`,
							value: effectiveForm.denyUsers,
							disabled: !channel || busy,
							describedBy: `${id}-deny-help`,
							members: knownMembers,
							bindings: effectiveBindings,
							onChange: (denyUsers) => editForm({ denyUsers })
						})]
					})
				]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Section$1, {
				title: t("channelChatGroupsTitle"),
				description: t("channelChatGroupsDescription"),
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChatGroupOverrides, {
					kind,
					listenMode: effectiveForm.groupListenMode,
					rows: effectiveForm.groups,
					projects: projectOptions,
					disabled: !channel || busy,
					onChange: (groups) => editForm({ groups })
				})
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "flex flex-wrap items-center justify-end gap-2 rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-5 py-3.5",
				children: [
					notice && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						role: "status",
						className: "m-0 mr-auto text-xs leading-5 text-(--dsw-alias-label-secondary)",
						children: notice
					}),
					errorMessage && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						role: "alert",
						className: "m-0 mr-auto text-xs leading-5 text-(--dsw-alias-state-error-primary)",
						children: errorMessage
					}),
					!errorMessage && dirty && !formValid && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						role: "alert",
						className: "m-0 mr-auto text-xs leading-5 text-(--dsw-alias-state-error-primary)",
						children: t(!credentialsValid ? "channelChatCredentialBothRequired" : !intervalValid || !countValid ? "channelChatThresholdInvalid" : !personaValid ? "channelChatPersonaInvalid" : !observerValid ? "channelChatObserverInvalid" : !bindingsValid ? "channelChatBindingInvalid" : "channelChatGroupInvalid")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
						type: "button",
						size: "sm",
						variant: "ghost",
						disabled: busy || !dirty,
						onClick: discardDraft,
						children: t("settingDiscard")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
						type: "button",
						size: "sm",
						variant: "primary",
						disabled: !channel || busy || !dirty || !formValid,
						onClick: () => handleSave("all"),
						children: t(saveMutation.isPending ? "channelSaving" : "channelSaveConfiguration")
					})
				]
			})
		] });
		$[193] = bindingsValid;
		$[194] = budgetValid;
		$[195] = busy;
		$[196] = channel;
		$[197] = cooldownValid;
		$[198] = countValid;
		$[199] = credentialsValid;
		$[200] = dirty;
		$[201] = discardDraft;
		$[202] = editForm;
		$[203] = editObserver;
		$[204] = editObserverCriteria;
		$[205] = effectiveBindings;
		$[206] = effectiveForm;
		$[207] = errorMessage;
		$[208] = forceCountValid;
		$[209] = forceWaitValid;
		$[210] = formValid;
		$[211] = handleSave;
		$[212] = hasCredential;
		$[213] = id;
		$[214] = instructionsValid;
		$[215] = intervalValid;
		$[216] = kind;
		$[217] = knownMembers;
		$[218] = listenModeTabs;
		$[219] = notice;
		$[220] = observerValid;
		$[221] = personaValid;
		$[222] = policyItems;
		$[223] = policyMenuOpen;
		$[224] = projectOptions;
		$[225] = quietValid;
		$[226] = saveMutation.isPending;
		$[227] = setPolicyMenuOpen;
		$[228] = t;
		$[229] = t89;
	} else t89 = $[229];
	let t90;
	if ($[230] !== t88 || $[231] !== t89) {
		t90 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: t80,
			children: [t88, t89]
		});
		$[230] = t88;
		$[231] = t89;
		$[232] = t90;
	} else t90 = $[232];
	const t91 = kind === "feishu" ? "channelFeishuEnvironment" : "channelQqEnvironment";
	let t92;
	if ($[233] !== t || $[234] !== t91) {
		t92 = t(t91);
		$[233] = t;
		$[234] = t91;
		$[235] = t92;
	} else t92 = $[235];
	let t93;
	if ($[236] !== t92) {
		t93 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Environment, { description: t92 });
		$[236] = t92;
		$[237] = t93;
	} else t93 = $[237];
	let t94;
	if ($[238] !== t90 || $[239] !== t93) {
		t94 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: t79,
			children: [t90, t93]
		});
		$[238] = t90;
		$[239] = t93;
		$[240] = t94;
	} else t94 = $[240];
	let t95;
	if ($[241] !== clearMutation.isPending || $[242] !== setConfirmingDelete) {
		t95 = () => {
			if (!clearMutation.isPending) setConfirmingDelete(false);
		};
		$[241] = clearMutation.isPending;
		$[242] = setConfirmingDelete;
		$[243] = t95;
	} else t95 = $[243];
	let t96;
	if ($[244] !== t) {
		t96 = t("channelDeleteTitle");
		$[244] = t;
		$[245] = t96;
	} else t96 = $[245];
	let t97;
	if ($[246] !== t) {
		t97 = t("channelCancel");
		$[246] = t;
		$[247] = t97;
	} else t97 = $[247];
	let t98;
	if ($[248] !== t) {
		t98 = t("channelDeleteDescription");
		$[248] = t;
		$[249] = t98;
	} else t98 = $[249];
	const t99 = clearMutation.isPending;
	let t100;
	if ($[250] !== setConfirmingDelete) {
		t100 = () => setConfirmingDelete(false);
		$[250] = setConfirmingDelete;
		$[251] = t100;
	} else t100 = $[251];
	let t101;
	if ($[252] !== t) {
		t101 = t("channelCancel");
		$[252] = t;
		$[253] = t101;
	} else t101 = $[253];
	let t102;
	if ($[254] !== clearMutation.isPending || $[255] !== t100 || $[256] !== t101) {
		t102 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
			variant: "outline",
			disabled: t99,
			onClick: t100,
			children: t101
		});
		$[254] = clearMutation.isPending;
		$[255] = t100;
		$[256] = t101;
		$[257] = t102;
	} else t102 = $[257];
	const t103 = clearMutation.isPending;
	const t104 = clearMutation.isPending ? "channelDeleting" : "channelDeleteConfirm";
	let t105;
	if ($[258] !== t || $[259] !== t104) {
		t105 = t(t104);
		$[258] = t;
		$[259] = t104;
		$[260] = t105;
	} else t105 = $[260];
	let t106;
	if ($[261] !== clearMutation.isPending || $[262] !== handleClearCredentials || $[263] !== t105) {
		t106 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
			variant: "outline",
			className: "[--dsh-button-outline-color:var(--dsw-alias-state-error-primary)] text-(--dsw-alias-state-error-primary)!",
			disabled: t103,
			onClick: handleClearCredentials,
			children: t105
		});
		$[261] = clearMutation.isPending;
		$[262] = handleClearCredentials;
		$[263] = t105;
		$[264] = t106;
	} else t106 = $[264];
	let t107;
	if ($[265] !== t102 || $[266] !== t106) {
		t107 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [t102, t106] });
		$[265] = t102;
		$[266] = t106;
		$[267] = t107;
	} else t107 = $[267];
	let t108;
	if ($[268] !== confirmingDelete || $[269] !== t107 || $[270] !== t95 || $[271] !== t96 || $[272] !== t97 || $[273] !== t98) {
		t108 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Modal, {
			open: confirmingDelete,
			onClose: t95,
			title: t96,
			closeLabel: t97,
			description: t98,
			footer: t107
		});
		$[268] = confirmingDelete;
		$[269] = t107;
		$[270] = t95;
		$[271] = t96;
		$[272] = t97;
		$[273] = t98;
		$[274] = t108;
	} else t108 = $[274];
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)(DetailHeader, {
			name: channel?.name ?? defaultName,
			icon: t71,
			actions: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "flex flex-wrap items-center gap-2.5",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
					tone: statusMap.tone,
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
						className: "inline-flex items-center gap-1.5",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.StateDot, {
							state: statusMap.dot,
							size: statusMap.dot === "ongoing" ? 12 : 7
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t(statusMap.label) })]
					})
				}), hasCredential && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
					size: "sm",
					variant: "outline",
					className: "[--dsh-button-outline-color:var(--dsw-alias-state-error-primary)] text-(--dsw-alias-state-error-primary)!",
					disabled: busy,
					onClick: () => setConfirmingDelete(true),
					children: t("channelChatClearCredentials")
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Switch, {
					checked: Boolean(channel?.enabled),
					disabled: busy,
					label: t("channelChatEnableSwitch"),
					onChange: handleToggleEnabled
				})] })]
			})
		}),
		t74,
		t75,
		t76,
		channel?.connectionError && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			role: "alert",
			className: "m-0 rounded-xl border border-(--dsw-alias-state-error-primary) px-4 py-3 text-xs leading-5 text-(--dsw-alias-state-error-primary)",
			children: t("channelChatConnectionErrorDetail", { error: channel.connectionError })
		}),
		lastDropText && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			role: "status",
			className: "m-0 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-(--dsw-alias-state-error-primary) px-4 py-3 text-xs leading-5 text-(--dsw-alias-state-error-primary)",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "min-w-0 break-all",
				children: lastDropText
			}), canQuickAllowLastDrop && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
				type: "button",
				size: "sm",
				variant: "outline",
				disabled: busy,
				onClick: () => editForm({ allowUsers: [...effectiveForm.allowUsers, lastDropBoundAccount ?? lastDrop.senderId] }),
				children: t("channelChatLastDropAddAllow")
			})]
		}),
		t77,
		t78,
		t94,
		t108
	] });
}
function _temp1$1(open_0) {
	return !open_0;
}
function _temp0$1(open) {
	return !open;
}
function _temp9$1(account) {
	return account.role === "bot";
}
function _temp8$2(item_3) {
	return item_3.trim();
}
function _temp7$4(item_2) {
	return item_2.trim();
}
function _temp6$4(item_1) {
	return item_1.trim();
}
function _temp5$6(item_0) {
	return item_0.trim();
}
function _temp4$9(project_0) {
	return {
		id: project_0.id,
		name: project_0.name
	};
}
function _temp3$15(project) {
	return project.available !== false;
}
function _temp2$25() {
	return getApiSupermeshProject();
}
function _temp$36() {
	return getApiSupermeshChannel();
}
// src/client/pages/channel/detail/components/feishu.tsx
function FeishuDetail() {
	const $ = (0, react_compiler_runtime.c)(1);
	let t0;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChatDetail, { kind: "feishu" }, "feishu");
		$[0] = t0;
	} else t0 = $[0];
	return t0;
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
			queryFn: _temp$35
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
function _temp$35() {
	return getApiSupermeshSetting();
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
// src/client/pages/channel/detail/components/qq.tsx
function QqDetail() {
	const $ = (0, react_compiler_runtime.c)(1);
	let t0;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChatDetail, { kind: "qq" }, "qq");
		$[0] = t0;
	} else t0 = $[0];
	return t0;
}
// src/client/pages/channel/detail/components/wechat.tsx
function WechatQrLogin(t0) {
	const $ = (0, react_compiler_runtime.c)(66);
	const { disabled, primary, relogin, onBound } = t0;
	const { t } = useTranslation();
	const client = (0, _tanstack_react_query.useQueryClient)();
	const [session, setSession] = (0, react.useState)(null);
	const [startError, setStartError] = (0, react.useState)(null);
	let t1;
	if ($[0] !== onBound) {
		t1 = (data) => {
			setStartError(null);
			if (data.status === "succeeded") {
				setSession(null);
				onBound(data.account?.login);
				return;
			}
			setSession(data);
		};
		$[0] = onBound;
		$[1] = t1;
	} else t1 = $[1];
	let t2;
	if ($[2] === Symbol.for("react.memo_cache_sentinel")) {
		t2 = (error) => {
			setStartError(error instanceof Error ? error.message : "qr_start_failed");
		};
		$[2] = t2;
	} else t2 = $[2];
	let t3;
	if ($[3] !== client) {
		t3 = () => client.invalidateQueries({ queryKey: keys.channel });
		$[3] = client;
		$[4] = t3;
	} else t3 = $[4];
	let t4;
	if ($[5] !== t1 || $[6] !== t3) {
		t4 = {
			mutationFn: _temp$34,
			onSuccess: t1,
			onError: t2,
			onSettled: t3
		};
		$[5] = t1;
		$[6] = t3;
		$[7] = t4;
	} else t4 = $[7];
	const startAuth = (0, _tanstack_react_query.useMutation)(t4);
	const authId = session?.id ?? "";
	let t5;
	if ($[8] !== authId) {
		t5 = keys.channelAuthentication("wechat", authId);
		$[8] = authId;
		$[9] = t5;
	} else t5 = $[9];
	let t6;
	if ($[10] !== authId || $[11] !== client || $[12] !== onBound) {
		t6 = async (t7) => {
			const { signal } = t7;
			const next = await getApiSupermeshChannelIdAuthenticationAuthenticationId({
				id: "wechat",
				authenticationId: authId
			}, { signal });
			if (next.status === "succeeded") {
				setSession(null);
				await client.invalidateQueries({ queryKey: keys.channel });
				onBound(next.account?.login);
			}
			return next;
		};
		$[10] = authId;
		$[11] = client;
		$[12] = onBound;
		$[13] = t6;
	} else t6 = $[13];
	const t7 = Boolean(authId);
	let t8;
	if ($[14] !== session?.status) {
		t8 = (query) => (query.state.data?.status ?? session?.status) === "pending" ? 1500 : false;
		$[14] = session?.status;
		$[15] = t8;
	} else t8 = $[15];
	let t9;
	if ($[16] !== t5 || $[17] !== t6 || $[18] !== t7 || $[19] !== t8) {
		t9 = {
			queryKey: t5,
			queryFn: t6,
			enabled: t7,
			staleTime: 0,
			refetchInterval: t8
		};
		$[16] = t5;
		$[17] = t6;
		$[18] = t7;
		$[19] = t8;
		$[20] = t9;
	} else t9 = $[20];
	const poll = (0, _tanstack_react_query.useQuery)(t9);
	const current = session ? poll.data ?? session : null;
	let t10;
	if ($[21] !== current) {
		t10 = current?.qrCodeDataUrl?.startsWith("data:image/") ? current.qrCodeDataUrl : null;
		$[21] = current;
		$[22] = t10;
	} else t10 = $[22];
	const safeQrDataUrl = t10;
	const isPending = startAuth.isPending || current?.status === "pending";
	const isScanned = current?.status === "pending" && current.qrStatus === "scanned";
	let t11;
	if ($[23] !== authId || $[24] !== poll || $[25] !== startAuth) {
		t11 = () => {
			setStartError(null);
			startAuth.mutate(void 0, { onSuccess: (next_0) => {
				if (next_0.status !== "succeeded" && next_0.id === authId) poll.refetch();
			} });
		};
		$[23] = authId;
		$[24] = poll;
		$[25] = startAuth;
		$[26] = t11;
	} else t11 = $[26];
	const handleRefresh = t11;
	let t12;
	if ($[27] === Symbol.for("react.memo_cache_sentinel")) {
		t12 = () => {
			setSession(null);
			setStartError(null);
		};
		$[27] = t12;
	} else t12 = $[27];
	const handleCancel = t12;
	let t13;
	if ($[28] !== t) {
		t13 = t("channelWechatQrSectionTitle");
		$[28] = t;
		$[29] = t13;
	} else t13 = $[29];
	let t14;
	if ($[30] !== t13) {
		t14 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", {
			className: "m-0 text-xs font-medium text-(--dsw-alias-label-primary)",
			children: t13
		});
		$[30] = t13;
		$[31] = t14;
	} else t14 = $[31];
	let t15;
	if ($[32] !== t) {
		t15 = t("channelWechatQrSectionHelp");
		$[32] = t;
		$[33] = t15;
	} else t15 = $[33];
	let t16;
	if ($[34] !== t15) {
		t16 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)",
			children: t15
		});
		$[34] = t15;
		$[35] = t16;
	} else t16 = $[35];
	let t17;
	if ($[36] !== t14 || $[37] !== t16) {
		t17 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "min-w-0 flex-1 basis-52",
			children: [t14, t16]
		});
		$[36] = t14;
		$[37] = t16;
		$[38] = t17;
	} else t17 = $[38];
	let t18;
	if ($[39] !== current || $[40] !== disabled || $[41] !== primary || $[42] !== relogin || $[43] !== startAuth || $[44] !== t) {
		t18 = !current && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
			size: "sm",
			variant: primary ? "primary" : "outline",
			disabled: disabled || startAuth.isPending,
			onClick: () => startAuth.mutate(),
			children: t(startAuth.isPending ? "channelWechatQrGenerating" : relogin ? "channelWechatQrRelogin" : "channelWechatQrBind")
		});
		$[39] = current;
		$[40] = disabled;
		$[41] = primary;
		$[42] = relogin;
		$[43] = startAuth;
		$[44] = t;
		$[45] = t18;
	} else t18 = $[45];
	let t19;
	if ($[46] !== t17 || $[47] !== t18) {
		t19 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-wrap items-center justify-between gap-3",
			children: [t17, t18]
		});
		$[46] = t17;
		$[47] = t18;
		$[48] = t19;
	} else t19 = $[48];
	let t20;
	if ($[49] !== startError || $[50] !== t) {
		t20 = startError && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			className: "m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)",
			children: t("channelWechatQrFailed", { error: startError })
		});
		$[49] = startError;
		$[50] = t;
		$[51] = t20;
	} else t20 = $[51];
	let t21;
	if ($[52] !== current || $[53] !== disabled || $[54] !== handleRefresh || $[55] !== isPending || $[56] !== isScanned || $[57] !== poll || $[58] !== safeQrDataUrl || $[59] !== startAuth.isPending || $[60] !== t) {
		t21 = current && current.status !== "succeeded" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-wrap items-center gap-4 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) p-4",
			children: [safeQrDataUrl && current.status === "pending" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("img", {
				src: safeQrDataUrl,
				alt: t("channelWechatQrAlt"),
				className: "size-40 shrink-0 rounded-xl border border-(--dsw-alias-border-l3) bg-white p-2"
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "flex min-w-48 flex-1 flex-col gap-2.5",
				children: [
					current.status === "pending" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
						role: "status",
						className: "m-0 inline-flex items-center gap-2 text-xs leading-5 text-(--dsw-alias-label-primary)",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.StateDot, {
							state: "ongoing",
							size: 12
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t(isScanned ? "channelWechatQrScannedHint" : safeQrDataUrl ? "channelWechatQrScanHint" : "channelWechatQrGenerating") })]
					}),
					current.status === "failed" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						role: "alert",
						className: "m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)",
						children: current.error === "qr_expired" ? t("channelQqQrExpired") : t("channelWechatQrFailed", { error: current.error || current.output })
					}),
					poll.error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						role: "alert",
						className: "m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)",
						children: t("channelWechatQrFailed", { error: poll.error instanceof Error ? poll.error.message : "poll_failed" })
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center gap-2",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
							size: "sm",
							variant: "outline",
							disabled: disabled || startAuth.isPending,
							onClick: handleRefresh,
							children: t("channelQqQrRefresh")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
							size: "sm",
							variant: "ghost",
							disabled: startAuth.isPending,
							onClick: handleCancel,
							children: t(isPending ? "channelQqQrCancel" : "channelCancel")
						})]
					})
				]
			})]
		});
		$[52] = current;
		$[53] = disabled;
		$[54] = handleRefresh;
		$[55] = isPending;
		$[56] = isScanned;
		$[57] = poll;
		$[58] = safeQrDataUrl;
		$[59] = startAuth.isPending;
		$[60] = t;
		$[61] = t21;
	} else t21 = $[61];
	let t22;
	if ($[62] !== t19 || $[63] !== t20 || $[64] !== t21) {
		t22 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-col gap-3",
			children: [
				t19,
				t20,
				t21
			]
		});
		$[62] = t19;
		$[63] = t20;
		$[64] = t21;
		$[65] = t22;
	} else t22 = $[65];
	return t22;
}
function _temp$34() {
	return postApiSupermeshChannelIdAuthentication({ id: "wechat" }, {});
}
function WechatDetail() {
	const $ = (0, react_compiler_runtime.c)(117);
	const { t } = useTranslation();
	const client = (0, _tanstack_react_query.useQueryClient)();
	let t0;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = {
			queryKey: keys.channel,
			queryFn: _temp2$24,
			refetchInterval: 8e3,
			staleTime: 0,
			gcTime: 0,
			refetchOnMount: "always"
		};
		$[0] = t0;
	} else t0 = $[0];
	const channels = (0, _tanstack_react_query.useQuery)(t0);
	const channel = channels.data?.find(_temp3$14);
	const hasCredential = Boolean(channel?.hasCredential);
	const [showRelogin, setShowRelogin] = (0, react.useState)(false);
	const [confirmingDelete, setConfirmingDelete] = (0, react.useState)(false);
	const [notice, setNotice] = (0, react.useState)(null);
	const [errorMessage, setErrorMessage] = (0, react.useState)(null);
	let t1;
	if ($[1] !== client) {
		t1 = {
			mutationFn: _temp4$8,
			onSettled: () => client.invalidateQueries({ queryKey: keys.channel })
		};
		$[1] = client;
		$[2] = t1;
	} else t1 = $[2];
	const toggleMutation = (0, _tanstack_react_query.useMutation)(t1);
	let t2;
	if ($[3] !== client) {
		t2 = {
			mutationFn: _temp5$5,
			onSettled: () => client.invalidateQueries({ queryKey: keys.channel })
		};
		$[3] = client;
		$[4] = t2;
	} else t2 = $[4];
	const clearMutation = (0, _tanstack_react_query.useMutation)(t2);
	const busy = toggleMutation.isPending || clearMutation.isPending;
	let t3;
	if ($[5] !== busy || $[6] !== hasCredential || $[7] !== setErrorMessage || $[8] !== setNotice || $[9] !== t || $[10] !== toggleMutation) {
		t3 = (nextEnabled) => {
			if (!hasCredential || busy) return;
			setNotice(null);
			setErrorMessage(null);
			toggleMutation.mutate(nextEnabled, { onError: (error) => {
				setErrorMessage(error instanceof Error ? error.message : t("channelSaveFailed"));
			} });
		};
		$[5] = busy;
		$[6] = hasCredential;
		$[7] = setErrorMessage;
		$[8] = setNotice;
		$[9] = t;
		$[10] = toggleMutation;
		$[11] = t3;
	} else t3 = $[11];
	const handleToggleEnabled = t3;
	let t4;
	if ($[12] !== clearMutation || $[13] !== hasCredential || $[14] !== setConfirmingDelete || $[15] !== setErrorMessage || $[16] !== setNotice || $[17] !== setShowRelogin || $[18] !== t) {
		t4 = () => {
			if (!hasCredential || clearMutation.isPending) return;
			setNotice(null);
			setErrorMessage(null);
			clearMutation.mutate(void 0, {
				onSuccess: () => {
					setConfirmingDelete(false);
					setShowRelogin(false);
				},
				onError: () => {
					setConfirmingDelete(false);
					setErrorMessage(t("channelDeleteFailed"));
				}
			});
		};
		$[12] = clearMutation;
		$[13] = hasCredential;
		$[14] = setConfirmingDelete;
		$[15] = setErrorMessage;
		$[16] = setNotice;
		$[17] = setShowRelogin;
		$[18] = t;
		$[19] = t4;
	} else t4 = $[19];
	const handleClearCredentials = t4;
	const statusMap = {
		connected: {
			dot: "done",
			tone: "success",
			label: "channelChatStatusConnected"
		},
		connecting: {
			dot: "ongoing",
			tone: "info",
			label: "channelChatStatusConnecting"
		},
		error: {
			dot: "error",
			tone: "danger",
			label: "channelChatStatusError"
		},
		disconnected: {
			dot: "idle",
			tone: "quiet",
			label: "channelChatStatusDisconnected"
		}
	}[channel?.connectionStatus ?? "disconnected"];
	const botAccount = channel?.accounts.find(_temp6$3)?.name;
	let t5;
	if ($[20] === Symbol.for("react.memo_cache_sentinel")) {
		t5 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(WeChatIcon, {
			width: 27,
			height: 27
		});
		$[20] = t5;
	} else t5 = $[20];
	let t6;
	if ($[21] !== t) {
		t6 = t("channelWechatPrivateBadge");
		$[21] = t;
		$[22] = t6;
	} else t6 = $[22];
	let t7;
	if ($[23] !== t6) {
		t7 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
			tone: "quiet",
			children: t6
		});
		$[23] = t6;
		$[24] = t7;
	} else t7 = $[24];
	let t8;
	if ($[25] !== t) {
		t8 = t("channelWechatAvailability");
		$[25] = t;
		$[26] = t8;
	} else t8 = $[26];
	let t9;
	if ($[27] !== t8) {
		t9 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "m-0 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-4 py-3 text-xs leading-5 text-(--dsw-alias-label-secondary)",
			children: t8
		});
		$[27] = t8;
		$[28] = t9;
	} else t9 = $[28];
	let t10;
	if ($[29] !== channels.isLoading || $[30] !== t) {
		t10 = channels.isLoading && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "status",
			className: "m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)",
			children: t("channelLoading")
		});
		$[29] = channels.isLoading;
		$[30] = t;
		$[31] = t10;
	} else t10 = $[31];
	let t11;
	if ($[32] !== channels.error || $[33] !== t) {
		t11 = channels.error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			className: "m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)",
			children: t("channelLoadFailed", { error: channels.error.message })
		});
		$[32] = channels.error;
		$[33] = t;
		$[34] = t11;
	} else t11 = $[34];
	let t12;
	if ($[35] !== notice) {
		t12 = notice && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "status",
			className: "m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)",
			children: notice
		});
		$[35] = notice;
		$[36] = t12;
	} else t12 = $[36];
	let t13;
	if ($[37] !== errorMessage) {
		t13 = errorMessage && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			className: "m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)",
			children: errorMessage
		});
		$[37] = errorMessage;
		$[38] = t13;
	} else t13 = $[38];
	const t14 = "grid min-w-0 items-start gap-4 @min-[780px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]";
	const t15 = "flex min-w-0 flex-col gap-4";
	const T0 = Section$1;
	const t16 = hasCredential ? "channelWechatConnectionTitle" : "channelWechatOnboardingTitle";
	let t17;
	if ($[39] !== t || $[40] !== t16) {
		t17 = t(t16);
		$[39] = t;
		$[40] = t16;
		$[41] = t17;
	} else t17 = $[41];
	const t18 = hasCredential ? "channelWechatConnectionDescription" : "channelWechatOnboardingDescription";
	let t19;
	if ($[42] !== t || $[43] !== t18) {
		t19 = t(t18);
		$[42] = t;
		$[43] = t18;
		$[44] = t19;
	} else t19 = $[44];
	const t20 = hasCredential && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: "flex flex-wrap items-center justify-between gap-3 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-3.5 py-2.5",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex min-w-0 flex-col gap-0.5",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				className: "inline-flex flex-wrap items-center gap-2 text-xs font-medium text-(--dsw-alias-label-primary)",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.StateDot, {
						state: statusMap.dot,
						size: statusMap.dot === "ongoing" ? 12 : 8
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t(statusMap.label) }),
					botAccount && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "font-normal text-(--dsw-alias-label-secondary)",
						children: `· ${t("channelChatBotIdentity", { name: botAccount })}`
					}),
					channel?.appId && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "font-mono text-[11px] font-normal text-(--dsw-alias-label-tertiary)",
						children: `(${channel.appId})`
					})
				]
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "text-[11px] leading-4 text-(--dsw-alias-label-tertiary)",
				children: t("channelWechatEnableSwitchHelp")
			})]
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
			size: "sm",
			variant: "outline",
			disabled: busy,
			onClick: () => setShowRelogin(_temp7$3),
			children: t(showRelogin ? "channelChatHideCredentials" : "channelWechatQrRelogin")
		})]
	});
	let t21;
	if ($[45] !== hasCredential || $[46] !== t) {
		t21 = !hasCredential && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-3.5 py-3 text-xs leading-5 whitespace-pre-line text-(--dsw-alias-label-secondary)",
			children: t("channelWechatSetupSteps")
		});
		$[45] = hasCredential;
		$[46] = t;
		$[47] = t21;
	} else t21 = $[47];
	let t22;
	if ($[48] !== busy || $[49] !== channel || $[50] !== hasCredential || $[51] !== setErrorMessage || $[52] !== setNotice || $[53] !== setShowRelogin || $[54] !== showRelogin || $[55] !== t) {
		t22 = (!hasCredential || showRelogin) && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: hasCredential ? "border-t border-(--dsw-alias-border-l3) pt-4" : "",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(WechatQrLogin, {
				disabled: !channel || busy,
				primary: !hasCredential,
				relogin: hasCredential,
				onBound: (botName) => {
					setShowRelogin(false);
					setErrorMessage(null);
					setNotice(botName ? t("channelWechatQrSucceeded", { name: botName }) : t("channelWechatQrSucceededGeneric"));
				}
			})
		});
		$[48] = busy;
		$[49] = channel;
		$[50] = hasCredential;
		$[51] = setErrorMessage;
		$[52] = setNotice;
		$[53] = setShowRelogin;
		$[54] = showRelogin;
		$[55] = t;
		$[56] = t22;
	} else t22 = $[56];
	let t23;
	if ($[57] !== T0 || $[58] !== t17 || $[59] !== t19 || $[60] !== t20 || $[61] !== t21 || $[62] !== t22) {
		t23 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(T0, {
			title: t17,
			description: t19,
			children: [
				t20,
				t21,
				t22
			]
		});
		$[57] = T0;
		$[58] = t17;
		$[59] = t19;
		$[60] = t20;
		$[61] = t21;
		$[62] = t22;
		$[63] = t23;
	} else t23 = $[63];
	let t24;
	if ($[64] !== t) {
		t24 = t("channelWechatLimitsTitle");
		$[64] = t;
		$[65] = t24;
	} else t24 = $[65];
	let t25;
	if ($[66] !== t) {
		t25 = t("channelWechatLimitsBody");
		$[66] = t;
		$[67] = t25;
	} else t25 = $[67];
	let t26;
	if ($[68] !== t25) {
		t26 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "m-0 text-xs leading-5 whitespace-pre-line text-(--dsw-alias-label-secondary)",
			children: t25
		});
		$[68] = t25;
		$[69] = t26;
	} else t26 = $[69];
	let t27;
	if ($[70] !== t24 || $[71] !== t26) {
		t27 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Section$1, {
			title: t24,
			children: t26
		});
		$[70] = t24;
		$[71] = t26;
		$[72] = t27;
	} else t27 = $[72];
	let t28;
	if ($[73] !== t23 || $[74] !== t27) {
		t28 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: t15,
			children: [t23, t27]
		});
		$[73] = t23;
		$[74] = t27;
		$[75] = t28;
	} else t28 = $[75];
	let t29;
	if ($[76] !== t) {
		t29 = t("channelWechatEnvironment");
		$[76] = t;
		$[77] = t29;
	} else t29 = $[77];
	let t30;
	if ($[78] !== t29) {
		t30 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Environment, { description: t29 });
		$[78] = t29;
		$[79] = t30;
	} else t30 = $[79];
	let t31;
	if ($[80] !== t28 || $[81] !== t30) {
		t31 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: t14,
			children: [t28, t30]
		});
		$[80] = t28;
		$[81] = t30;
		$[82] = t31;
	} else t31 = $[82];
	let t32;
	if ($[83] !== clearMutation.isPending || $[84] !== setConfirmingDelete) {
		t32 = () => {
			if (!clearMutation.isPending) setConfirmingDelete(false);
		};
		$[83] = clearMutation.isPending;
		$[84] = setConfirmingDelete;
		$[85] = t32;
	} else t32 = $[85];
	let t33;
	if ($[86] !== t) {
		t33 = t("channelDeleteTitle");
		$[86] = t;
		$[87] = t33;
	} else t33 = $[87];
	let t34;
	if ($[88] !== t) {
		t34 = t("channelCancel");
		$[88] = t;
		$[89] = t34;
	} else t34 = $[89];
	let t35;
	if ($[90] !== t) {
		t35 = t("channelDeleteDescription");
		$[90] = t;
		$[91] = t35;
	} else t35 = $[91];
	const t36 = clearMutation.isPending;
	let t37;
	if ($[92] !== setConfirmingDelete) {
		t37 = () => setConfirmingDelete(false);
		$[92] = setConfirmingDelete;
		$[93] = t37;
	} else t37 = $[93];
	let t38;
	if ($[94] !== t) {
		t38 = t("channelCancel");
		$[94] = t;
		$[95] = t38;
	} else t38 = $[95];
	let t39;
	if ($[96] !== clearMutation.isPending || $[97] !== t37 || $[98] !== t38) {
		t39 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
			variant: "outline",
			disabled: t36,
			onClick: t37,
			children: t38
		});
		$[96] = clearMutation.isPending;
		$[97] = t37;
		$[98] = t38;
		$[99] = t39;
	} else t39 = $[99];
	const t40 = clearMutation.isPending;
	const t41 = clearMutation.isPending ? "channelDeleting" : "channelDeleteConfirm";
	let t42;
	if ($[100] !== t || $[101] !== t41) {
		t42 = t(t41);
		$[100] = t;
		$[101] = t41;
		$[102] = t42;
	} else t42 = $[102];
	let t43;
	if ($[103] !== clearMutation.isPending || $[104] !== handleClearCredentials || $[105] !== t42) {
		t43 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
			variant: "outline",
			className: "[--dsh-button-outline-color:var(--dsw-alias-state-error-primary)] text-(--dsw-alias-state-error-primary)!",
			disabled: t40,
			onClick: handleClearCredentials,
			children: t42
		});
		$[103] = clearMutation.isPending;
		$[104] = handleClearCredentials;
		$[105] = t42;
		$[106] = t43;
	} else t43 = $[106];
	let t44;
	if ($[107] !== t39 || $[108] !== t43) {
		t44 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [t39, t43] });
		$[107] = t39;
		$[108] = t43;
		$[109] = t44;
	} else t44 = $[109];
	let t45;
	if ($[110] !== confirmingDelete || $[111] !== t32 || $[112] !== t33 || $[113] !== t34 || $[114] !== t35 || $[115] !== t44) {
		t45 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Modal, {
			open: confirmingDelete,
			onClose: t32,
			title: t33,
			closeLabel: t34,
			description: t35,
			footer: t44
		});
		$[110] = confirmingDelete;
		$[111] = t32;
		$[112] = t33;
		$[113] = t34;
		$[114] = t35;
		$[115] = t44;
		$[116] = t45;
	} else t45 = $[116];
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)(DetailHeader, {
			name: channel?.name ?? t("triggerWechat"),
			icon: t5,
			actions: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "flex flex-wrap items-center gap-2.5",
				children: [
					t7,
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
						tone: statusMap.tone,
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
							className: "inline-flex items-center gap-1.5",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.StateDot, {
								state: statusMap.dot,
								size: statusMap.dot === "ongoing" ? 12 : 7
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t(statusMap.label) })]
						})
					}),
					hasCredential && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
						size: "sm",
						variant: "outline",
						className: "[--dsh-button-outline-color:var(--dsw-alias-state-error-primary)] text-(--dsw-alias-state-error-primary)!",
						disabled: busy,
						onClick: () => setConfirmingDelete(true),
						children: t("channelChatClearCredentials")
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Switch, {
						checked: Boolean(channel?.enabled),
						disabled: busy,
						label: t("channelChatEnableSwitch"),
						onChange: handleToggleEnabled
					})] })
				]
			})
		}),
		t9,
		t10,
		t11,
		channel?.connectionError && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			role: "alert",
			className: "m-0 rounded-xl border border-(--dsw-alias-state-error-primary) px-4 py-3 text-xs leading-5 text-(--dsw-alias-state-error-primary)",
			children: t("channelChatConnectionErrorDetail", { error: channel.connectionError })
		}),
		t12,
		t13,
		t31,
		t45
	] });
}
function _temp7$3(open) {
	return !open;
}
function _temp6$3(account) {
	return account.role === "bot";
}
function _temp5$5() {
	return deleteApiSupermeshChannelIdCredential({ id: "wechat" });
}
function _temp4$8(enabled) {
	return putApiSupermeshChannelIdConfiguration({ id: "wechat" }, { enabled });
}
function _temp3$14(item) {
	return item.id === "wechat";
}
function _temp2$24() {
	return getApiSupermeshChannel();
}
// src/client/pages/channel/detail/page.tsx
function ChannelDetail() {
	const $ = (0, react_compiler_runtime.c)(23);
	const { t } = useTranslation();
	const { go } = useActions();
	const kind = useStore(_temp$33);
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
	if ($[11] === Symbol.for("react.memo_cache_sentinel")) {
		t7 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Case, {
			cond: "qq",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(QqDetail, {})
		});
		$[11] = t7;
	} else t7 = $[11];
	let t8;
	if ($[12] === Symbol.for("react.memo_cache_sentinel")) {
		t8 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Case, {
			cond: "wechat",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(WechatDetail, {})
		});
		$[12] = t8;
	} else t8 = $[12];
	let t9;
	if ($[13] !== t) {
		t9 = t("channelMissing");
		$[13] = t;
		$[14] = t9;
	} else t9 = $[14];
	let t10;
	if ($[15] !== t9) {
		t10 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Case, {
			cond: null,
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Empty, {
				compact: true,
				title: t9
			})
		});
		$[15] = t9;
		$[16] = t10;
	} else t10 = $[16];
	let t11;
	if ($[17] !== kind || $[18] !== t10) {
		t11 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Switch$8, {
			value: kind,
			children: [
				t4,
				t5,
				t6,
				t7,
				t8,
				t10
			]
		});
		$[17] = kind;
		$[18] = t10;
		$[19] = t11;
	} else t11 = $[19];
	let t12;
	if ($[20] !== t11 || $[21] !== t3) {
		t12 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
			className: "@container flex min-w-0 flex-col gap-5 pb-10",
			children: [t3, t11]
		});
		$[20] = t11;
		$[21] = t3;
		$[22] = t12;
	} else t12 = $[22];
	return t12;
}
function _temp$33(state) {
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
			queryFn: _temp$32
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
	const unsupported = channel_0?.supported === false || channel_0?.status === "unsupported";
	const t3 = !configured ? "channelNotConfigured" : unsupported ? "channelUnsupported" : connected ? "channelConnected" : channel_0?.status === "disabled" ? "channelDisabled" : "overviewDisconnected";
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
			gitlab: "GitLab",
			qq: "QQ",
			wechat: "微信"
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
			feishu: FeishuIcon,
			qq: QQIcon,
			wechat: WeChatIcon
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
			feishu: "channelFeishuDescription",
			qq: "channelQqDescription",
			wechat: "channelWechatDescription"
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
	if ($[48] !== error || $[49] !== t || $[50] !== unsupported) {
		t18 = error ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			role: "alert",
			className: "mt-auto text-xs leading-5 text-(--dsw-alias-state-error-primary)",
			children: t("channelLoadFailed", { error: error.message })
		}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "mt-auto text-xs text-(--dsw-alias-state-business-primary) underline-offset-4 group-hover:underline",
			children: t(unsupported ? "channelUnsupported" : "channelConfigure")
		});
		$[48] = error;
		$[49] = t;
		$[50] = unsupported;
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
function _temp$32() {
	return getApiSupermeshChannel();
}
// src/client/pages/channel/page.tsx
const fallbackKinds = [
	"github",
	"gitlab",
	"feishu",
	"qq",
	"wechat"
];
function Channel() {
	const $ = (0, react_compiler_runtime.c)(30);
	const { t } = useTranslation();
	let t0;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = {
			queryKey: keys.channel,
			queryFn: _temp$31
		};
		$[0] = t0;
	} else t0 = $[0];
	const { data: channels } = (0, _tanstack_react_query.useQuery)(t0);
	let t1;
	let t2;
	let t3;
	let t4;
	if ($[1] !== channels || $[2] !== t) {
		const kinds = channels?.length ? [...channels].sort(_temp2$23).map(_temp3$13) : fallbackKinds;
		t3 = "@container flex flex-col gap-5 pb-10";
		let t5;
		if ($[7] !== t) {
			t5 = t("tabChannels");
			$[7] = t;
			$[8] = t5;
		} else t5 = $[8];
		let t6;
		if ($[9] !== t5) {
			t6 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
				className: "m-0 text-base font-medium",
				children: t5
			});
			$[9] = t5;
			$[10] = t6;
		} else t6 = $[10];
		let t7;
		if ($[11] !== t) {
			t7 = t("channelDescription");
			$[11] = t;
			$[12] = t7;
		} else t7 = $[12];
		let t8;
		if ($[13] !== t7) {
			t8 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: "m-0 text-[13px] leading-5 text-(--dsw-alias-label-secondary)",
				children: t7
			});
			$[13] = t7;
			$[14] = t8;
		} else t8 = $[14];
		if ($[15] !== t6 || $[16] !== t8) {
			t4 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
				className: "flex flex-col gap-1.5",
				children: [t6, t8]
			});
			$[15] = t6;
			$[16] = t8;
			$[17] = t4;
		} else t4 = $[17];
		t1 = "grid gap-4 @min-[500px]:grid-cols-2 @min-[880px]:grid-cols-3";
		t2 = kinds.map(_temp4$7);
		$[1] = channels;
		$[2] = t;
		$[3] = t1;
		$[4] = t2;
		$[5] = t3;
		$[6] = t4;
	} else {
		t1 = $[3];
		t2 = $[4];
		t3 = $[5];
		t4 = $[6];
	}
	let t5;
	if ($[18] !== t1 || $[19] !== t2) {
		t5 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: t1,
			children: t2
		});
		$[18] = t1;
		$[19] = t2;
		$[20] = t5;
	} else t5 = $[20];
	let t6;
	if ($[21] !== t) {
		t6 = t("channelSingleAccount");
		$[21] = t;
		$[22] = t6;
	} else t6 = $[22];
	let t7;
	if ($[23] !== t6) {
		t7 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "m-0 text-xs leading-5 text-(--dsw-alias-label-tertiary)",
			children: t6
		});
		$[23] = t6;
		$[24] = t7;
	} else t7 = $[24];
	let t8;
	if ($[25] !== t3 || $[26] !== t4 || $[27] !== t5 || $[28] !== t7) {
		t8 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
			className: t3,
			children: [
				t4,
				t5,
				t7
			]
		});
		$[25] = t3;
		$[26] = t4;
		$[27] = t5;
		$[28] = t7;
		$[29] = t8;
	} else t8 = $[29];
	return t8;
}
function _temp4$7(kind) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Card, { kind }, kind);
}
function _temp3$13(channel) {
	return channel.kind;
}
function _temp2$23(left, right) {
	return Number(right.status === "online") - Number(left.status === "online");
}
function _temp$31() {
	return getApiSupermeshChannel();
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
// src/client/pages/chat/model.ts
function formatShortTime(iso) {
	if (!iso) return "—";
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) return iso;
	const now = /* @__PURE__ */ new Date();
	return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate() ? date.toLocaleTimeString([], {
		hour: "2-digit",
		minute: "2-digit",
		second: "2-digit"
	}) : date.toLocaleString([], {
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit"
	});
}
function phaseMeta(phase, bufferedCount, t) {
	switch (phase) {
		case "evaluating": return {
			dot: "ongoing",
			tone: "info",
			label: t("chatPhaseEvaluating")
		};
		case "buffered": return {
			dot: "ongoing",
			tone: "warning",
			label: t("chatPhaseBuffered", { count: bufferedCount })
		};
		case "cooldown": return {
			dot: "done",
			tone: "quiet",
			label: t("chatPhaseCooldown")
		};
		case "idle": return {
			dot: "done",
			tone: "success",
			label: t("chatPhaseIdle")
		};
		default: return {
			dot: "idle",
			tone: "quiet",
			label: t("chatPhaseDisabled")
		};
	}
}
function messageStatusMeta(status) {
	switch (status) {
		case "buffered": return {
			tone: "warning",
			label: "chatStatusBuffered"
		};
		case "notified": return {
			tone: "success",
			label: "chatStatusNotified"
		};
		case "dismissed": return {
			tone: "quiet",
			label: "chatStatusDismissed"
		};
		case "direct": return {
			tone: "info",
			label: "chatStatusDirect"
		};
		case "followed": return {
			tone: "neutral",
			label: "chatStatusFollowed"
		};
		case "bot": return {
			tone: "neutral",
			label: "chatStatusBot"
		};
		default: return {
			tone: "quiet",
			label: "chatStatusArchived"
		};
	}
}
function runOutcomeMeta(outcome) {
	switch (outcome) {
		case "notify": return {
			tone: "success",
			label: "chatRunOutcomeNotify"
		};
		case "suppressed": return {
			tone: "warning",
			label: "chatRunOutcomeSuppressed"
		};
		case "error": return {
			tone: "danger",
			label: "chatRunOutcomeError"
		};
		default: return {
			tone: "quiet",
			label: "chatRunOutcomeIgnore"
		};
	}
}
function triggerReasonLabel(reason, t) {
	switch (reason) {
		case "count": return t("chatRunTriggerCount");
		case "interval": return t("chatRunTriggerInterval");
		case "force_count": return t("chatRunTriggerForceCount");
		case "force_wait": return t("chatRunTriggerForceWait");
		case "manual": return t("chatRunTriggerManual");
		default: return reason;
	}
}
function suppressionReasonLabel(reason, t) {
	if (!reason) return "";
	switch (reason) {
		case "speak_cooldown": return t("chatRunSuppressionCooldown");
		case "pending_approval_exists": return t("chatRunSuppressionPending");
		case "duplicate_pending_approval": return t("chatRunSuppressionDuplicate");
		case "hourly_budget_exceeded": return t("chatRunSuppressionBudget");
		case "superseded_by_direct_mention": return t("chatRunSuppressionSuperseded");
		default: return reason;
	}
}
function formatChatRoomTitle(room, t) {
	const cleaned = sanitizeChatTitle(room.title);
	if (cleaned && cleaned !== room.chatId && !isOpaqueIdentifier(cleaned)) return {
		text: cleaned,
		title: cleaned
	};
	return {
		text: `${room.channelId === "feishu" ? t("triggerFeishu") : room.channelId === "qq" ? t("triggerQq") : t("triggerWechat")} ${room.scope === "direct" ? t("chatRoomScopeDirect") : t("chatRoomScopeGroup")} · ${middleEllipsis(room.chatId, {
			head: 8,
			tail: 7
		})}`,
		title: room.chatId
	};
}
function formatChatMessageSender(msg) {
	const name = msg.senderName?.trim() ?? "";
	const id = msg.senderId?.trim() ?? "";
	if (name && name !== id && !isOpaqueIdentifier(name)) return {
		text: name,
		...id ? { title: id } : {}
	};
	const raw = name || id;
	if (!raw) return { text: "" };
	return {
		text: isOpaqueIdentifier(raw) || raw.length > 20 ? middleEllipsis(raw, {
			head: 8,
			tail: 6
		}) : raw,
		title: raw
	};
}
function formatChatRoomPreview(room) {
	const body = sanitizeChatText(room.lastMessagePreview ?? "").replace(/\s+/g, " ").trim();
	if (!body) return "";
	const sender = formatActorDisplay(room.lastSenderName);
	return sender ? `${sender}: ${body}` : body;
}
// src/client/pages/chat/components/message-stream.tsx
const STATUS_FILTERS = [
	{
		id: "all",
		label: "chatStatusAll"
	},
	{
		id: "buffered",
		label: "chatStatusBuffered"
	},
	{
		id: "notified",
		label: "chatStatusNotified"
	},
	{
		id: "dismissed",
		label: "chatStatusDismissed"
	},
	{
		id: "direct",
		label: "chatStatusDirect"
	},
	{
		id: "followed",
		label: "chatStatusFollowed"
	},
	{
		id: "bot",
		label: "chatStatusBot"
	}
];
function MessageStream(t0) {
	const $ = (0, react_compiler_runtime.c)(47);
	const { detail, query, statusFilter, includeDismissed, onQueryChange, onStatusFilterChange, onIncludeDismissedChange, onOpenThread } = t0;
	const { t } = useTranslation();
	let t1;
	if ($[0] !== t) {
		t1 = t("chatSearchMessagesPlaceholder");
		$[0] = t;
		$[1] = t1;
	} else t1 = $[1];
	let t2;
	if ($[2] !== t) {
		t2 = t("chatSearchMessagesPlaceholder");
		$[2] = t;
		$[3] = t2;
	} else t2 = $[3];
	let t3;
	if ($[4] !== onQueryChange) {
		t3 = (event) => onQueryChange(event.target.value);
		$[4] = onQueryChange;
		$[5] = t3;
	} else t3 = $[5];
	let t4;
	if ($[6] !== query || $[7] !== t1 || $[8] !== t2 || $[9] !== t3) {
		t4 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "min-w-44 flex-1",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
				type: "search",
				value: query,
				placeholder: t1,
				"aria-label": t2,
				className: "!text-xs",
				onChange: t3
			})
		});
		$[6] = query;
		$[7] = t1;
		$[8] = t2;
		$[9] = t3;
		$[10] = t4;
	} else t4 = $[10];
	let t5;
	if ($[11] !== detail.dismissedCount || $[12] !== includeDismissed || $[13] !== onIncludeDismissedChange || $[14] !== t) {
		t5 = detail.dismissedCount > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
			className: "inline-flex cursor-pointer items-center gap-2 text-xs text-(--dsw-alias-label-secondary)",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Switch, {
				checked: includeDismissed,
				label: t("chatShowDismissed", { count: detail.dismissedCount }),
				onChange: onIncludeDismissedChange
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "tabular-nums",
				children: t("chatShowDismissed", { count: detail.dismissedCount })
			})]
		});
		$[11] = detail.dismissedCount;
		$[12] = includeDismissed;
		$[13] = onIncludeDismissedChange;
		$[14] = t;
		$[15] = t5;
	} else t5 = $[15];
	let t6;
	if ($[16] !== t4 || $[17] !== t5) {
		t6 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-wrap items-center gap-2.5",
			children: [t4, t5]
		});
		$[16] = t4;
		$[17] = t5;
		$[18] = t6;
	} else t6 = $[18];
	let t7;
	if ($[19] !== t) {
		t7 = t("chatSubTabMessages");
		$[19] = t;
		$[20] = t7;
	} else t7 = $[20];
	let t8;
	if ($[21] !== onStatusFilterChange || $[22] !== statusFilter || $[23] !== t) {
		t8 = STATUS_FILTERS.map((item) => {
			const active = statusFilter === item.id;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
				type: "button",
				"aria-pressed": active,
				onClick: () => onStatusFilterChange(item.id),
				className: `h-6 cursor-pointer rounded-md border px-2 text-[11px] leading-4 font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-(--dsw-alias-state-business-primary) ${active ? "border-(--dsw-alias-state-business-primary) bg-(--dsw-alias-interactive-bg-hover) text-(--dsw-alias-label-primary)" : "border-(--dsw-alias-border-l3) bg-transparent text-(--dsw-alias-label-secondary) hover:bg-(--dsw-alias-interactive-bg-hover)"}`,
				children: t(item.label)
			}, item.id);
		});
		$[21] = onStatusFilterChange;
		$[22] = statusFilter;
		$[23] = t;
		$[24] = t8;
	} else t8 = $[24];
	let t9;
	if ($[25] !== t7 || $[26] !== t8) {
		t9 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "flex flex-wrap items-center gap-1.5",
			role: "group",
			"aria-label": t7,
			children: t8
		});
		$[25] = t7;
		$[26] = t8;
		$[27] = t9;
	} else t9 = $[27];
	let t10;
	if ($[28] !== detail.messages.length || $[29] !== detail.totalMessages || $[30] !== t) {
		t10 = t("chatMessagesSummary", {
			visible: detail.messages.length,
			total: detail.totalMessages
		});
		$[28] = detail.messages.length;
		$[29] = detail.totalMessages;
		$[30] = t;
		$[31] = t10;
	} else t10 = $[31];
	let t11;
	if ($[32] !== t10) {
		t11 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "text-[11px] leading-4 text-(--dsw-alias-label-tertiary) tabular-nums",
			children: t10
		});
		$[32] = t10;
		$[33] = t11;
	} else t11 = $[33];
	let t12;
	if ($[34] !== t11 || $[35] !== t9) {
		t12 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-wrap items-center justify-between gap-2",
			children: [t9, t11]
		});
		$[34] = t11;
		$[35] = t9;
		$[36] = t12;
	} else t12 = $[36];
	let t13;
	if ($[37] !== t12 || $[38] !== t6) {
		t13 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-col gap-2.5 border-b border-(--dsw-alias-border-l3) px-4 py-3",
			children: [t6, t12]
		});
		$[37] = t12;
		$[38] = t6;
		$[39] = t13;
	} else t13 = $[39];
	let t14;
	if ($[40] !== detail.messages || $[41] !== onOpenThread || $[42] !== t) {
		t14 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "flex flex-col overflow-y-auto @min-[820px]:max-h-[560px]",
			children: detail.messages.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Empty, {
				className: "!min-h-0 !gap-2.5 !py-10",
				title: t("chatMessagesEmpty"),
				description: t("chatMessagesEmptyDescription"),
				icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ActivityIcon, {
					width: 22,
					height: 22
				})
			}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
				className: "m-0 flex list-none flex-col p-0",
				children: detail.messages.map((msg) => {
					const meta = messageStatusMeta(msg.status);
					const muted = msg.status === "dismissed";
					const sender = formatChatMessageSender(msg);
					const bodyText = msg.text ? sanitizeChatText(msg.text) : "";
					const runTitle = msg.runTitle ? sanitizeChatTitle(msg.runTitle) : "";
					return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
						className: `flex flex-col gap-1.5 border-b border-(--dsw-alias-border-l3) px-4 py-3 last:border-b-0 ${muted ? "opacity-70" : ""}`,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "flex flex-wrap items-center justify-between gap-2",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "flex min-w-0 flex-wrap items-center gap-1.5",
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											title: sender.title,
											className: "truncate whitespace-nowrap text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)",
											children: sender.text
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
											tone: meta.tone,
											children: t(meta.label)
										}),
										msg.imagePaths && msg.imagePaths.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
											tone: "outline",
											children: t("chatMessageImageCount", { count: msg.imagePaths.length })
										})
									]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "flex shrink-0 items-center gap-2",
									children: [msg.threadId && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
										size: "sm",
										variant: "ghost",
										className: "!h-6 !px-2 !text-[11px]",
										onClick: () => onOpenThread(msg.threadId),
										children: t("chatOpenTriggerThread")
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "text-[11px] leading-4 text-(--dsw-alias-label-tertiary) tabular-nums",
										children: formatShortTime(msg.createdAt)
									})]
								})]
							}),
							bodyText && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: "m-0 text-[13px] leading-5 whitespace-pre-wrap break-words text-(--dsw-alias-label-primary)",
								children: bodyText
							}),
							runTitle && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: "m-0 text-xs leading-4 text-(--dsw-alias-label-secondary)",
								children: t("chatMessageProposalTitle", { title: runTitle })
							}),
							msg.dismissedReason && msg.status === "dismissed" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: "m-0 text-[11px] leading-4 text-(--dsw-alias-label-tertiary)",
								children: t("chatMessageDismissedReason", { reason: msg.dismissedReason })
							})
						]
					}, msg.messageId);
				})
			})
		});
		$[40] = detail.messages;
		$[41] = onOpenThread;
		$[42] = t;
		$[43] = t14;
	} else t14 = $[43];
	let t15;
	if ($[44] !== t13 || $[45] !== t14) {
		t15 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex min-w-0 flex-col",
			children: [t13, t14]
		});
		$[44] = t13;
		$[45] = t14;
		$[46] = t15;
	} else t15 = $[46];
	return t15;
}
// src/client/pages/chat/components/observer-history.tsx
function ObserverHistory(t0) {
	const $ = (0, react_compiler_runtime.c)(81);
	const { detail, onOpenThread } = t0;
	const { t } = useTranslation();
	const { room, channel, runs } = detail;
	let t1;
	if ($[0] !== room.live.bufferedCount || $[1] !== room.live.phase || $[2] !== t) {
		t1 = phaseMeta(room.live.phase, room.live.bufferedCount, t);
		$[0] = room.live.bufferedCount;
		$[1] = room.live.phase;
		$[2] = t;
		$[3] = t1;
	} else t1 = $[3];
	const phase = t1;
	let t2;
	if ($[4] !== channel.budget.limit || $[5] !== channel.budget.used || $[6] !== t) {
		t2 = channel.budget.limit <= 0 ? t("chatBudgetUnlimited", { used: channel.budget.used }) : t("chatBudgetUsage", {
			used: channel.budget.used,
			limit: channel.budget.limit
		});
		$[4] = channel.budget.limit;
		$[5] = channel.budget.used;
		$[6] = t;
		$[7] = t2;
	} else t2 = $[7];
	const budgetText = t2;
	let t3;
	if ($[8] !== t) {
		t3 = t("chatStatPhase");
		$[8] = t;
		$[9] = t3;
	} else t3 = $[9];
	let t4;
	if ($[10] !== t3) {
		t4 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "text-[11px] leading-4 text-(--dsw-alias-label-tertiary)",
			children: t3
		});
		$[10] = t3;
		$[11] = t4;
	} else t4 = $[11];
	const t5 = phase.dot === "ongoing" ? 10 : 7;
	let t6;
	if ($[12] !== phase.dot || $[13] !== t5) {
		t6 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.StateDot, {
			state: phase.dot,
			size: t5
		});
		$[12] = phase.dot;
		$[13] = t5;
		$[14] = t6;
	} else t6 = $[14];
	let t7;
	if ($[15] !== phase.label) {
		t7 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "tabular-nums",
			children: phase.label
		});
		$[15] = phase.label;
		$[16] = t7;
	} else t7 = $[16];
	let t8;
	if ($[17] !== t6 || $[18] !== t7) {
		t8 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
			className: "inline-flex items-center gap-1.5 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)",
			children: [t6, t7]
		});
		$[17] = t6;
		$[18] = t7;
		$[19] = t8;
	} else t8 = $[19];
	let t9;
	if ($[20] !== t4 || $[21] !== t8) {
		t9 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-col gap-1 border-r border-b border-(--dsw-alias-border-l3) px-4 py-3 @min-[640px]:border-b-0",
			children: [t4, t8]
		});
		$[20] = t4;
		$[21] = t8;
		$[22] = t9;
	} else t9 = $[22];
	let t10;
	if ($[23] !== t) {
		t10 = t("chatStatBuffered");
		$[23] = t;
		$[24] = t10;
	} else t10 = $[24];
	let t11;
	if ($[25] !== t10) {
		t11 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "text-[11px] leading-4 text-(--dsw-alias-label-tertiary)",
			children: t10
		});
		$[25] = t10;
		$[26] = t11;
	} else t11 = $[26];
	let t12;
	if ($[27] !== room.live.bufferedCount || $[28] !== t) {
		t12 = t("chatStatMessagesCount", { count: room.live.bufferedCount });
		$[27] = room.live.bufferedCount;
		$[28] = t;
		$[29] = t12;
	} else t12 = $[29];
	let t13;
	if ($[30] !== t12) {
		t13 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary) tabular-nums",
			children: t12
		});
		$[30] = t12;
		$[31] = t13;
	} else t13 = $[31];
	let t14;
	if ($[32] !== t11 || $[33] !== t13) {
		t14 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-col gap-1 border-b border-(--dsw-alias-border-l3) px-4 py-3 @min-[640px]:border-r @min-[640px]:border-b-0",
			children: [t11, t13]
		});
		$[32] = t11;
		$[33] = t13;
		$[34] = t14;
	} else t14 = $[34];
	let t15;
	if ($[35] !== t) {
		t15 = t("chatStatBudget");
		$[35] = t;
		$[36] = t15;
	} else t15 = $[36];
	let t16;
	if ($[37] !== t15) {
		t16 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "text-[11px] leading-4 text-(--dsw-alias-label-tertiary)",
			children: t15
		});
		$[37] = t15;
		$[38] = t16;
	} else t16 = $[38];
	let t17;
	if ($[39] !== budgetText) {
		t17 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary) tabular-nums",
			children: budgetText
		});
		$[39] = budgetText;
		$[40] = t17;
	} else t17 = $[40];
	let t18;
	if ($[41] !== t16 || $[42] !== t17) {
		t18 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-col gap-1 border-r border-(--dsw-alias-border-l3) px-4 py-3",
			children: [t16, t17]
		});
		$[41] = t16;
		$[42] = t17;
		$[43] = t18;
	} else t18 = $[43];
	let t19;
	if ($[44] !== t) {
		t19 = t("chatStatCooldown");
		$[44] = t;
		$[45] = t19;
	} else t19 = $[45];
	let t20;
	if ($[46] !== t19) {
		t20 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "text-[11px] leading-4 text-(--dsw-alias-label-tertiary)",
			children: t19
		});
		$[46] = t19;
		$[47] = t20;
	} else t20 = $[47];
	let t21;
	if ($[48] !== room.live.cooldownUntil || $[49] !== t) {
		t21 = room.live.cooldownUntil ? t("chatStatCooldownUntil", { time: formatShortTime(room.live.cooldownUntil) }) : t("chatStatNoCooldown");
		$[48] = room.live.cooldownUntil;
		$[49] = t;
		$[50] = t21;
	} else t21 = $[50];
	let t22;
	if ($[51] !== t21) {
		t22 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary) tabular-nums",
			children: t21
		});
		$[51] = t21;
		$[52] = t22;
	} else t22 = $[52];
	let t23;
	if ($[53] !== t20 || $[54] !== t22) {
		t23 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-col gap-1 px-4 py-3",
			children: [t20, t22]
		});
		$[53] = t20;
		$[54] = t22;
		$[55] = t23;
	} else t23 = $[55];
	let t24;
	if ($[56] !== t14 || $[57] !== t18 || $[58] !== t23 || $[59] !== t9) {
		t24 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "grid grid-cols-2 border-b border-(--dsw-alias-border-l3) @min-[640px]:grid-cols-4",
			children: [
				t9,
				t14,
				t18,
				t23
			]
		});
		$[56] = t14;
		$[57] = t18;
		$[58] = t23;
		$[59] = t9;
		$[60] = t24;
	} else t24 = $[60];
	let t25;
	if ($[61] !== t) {
		t25 = t("chatRunsTitle");
		$[61] = t;
		$[62] = t25;
	} else t25 = $[62];
	let t26;
	if ($[63] !== t25) {
		t26 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "font-medium text-(--dsw-alias-label-primary)",
			children: t25
		});
		$[63] = t25;
		$[64] = t26;
	} else t26 = $[64];
	let t27;
	if ($[65] !== runs.length || $[66] !== t) {
		t27 = t("chatRunsSummary", { count: runs.length });
		$[65] = runs.length;
		$[66] = t;
		$[67] = t27;
	} else t27 = $[67];
	let t28;
	if ($[68] !== t27) {
		t28 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "text-[11px] text-(--dsw-alias-label-tertiary) tabular-nums",
			children: t27
		});
		$[68] = t27;
		$[69] = t28;
	} else t28 = $[69];
	let t29;
	if ($[70] !== t26 || $[71] !== t28) {
		t29 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex items-center justify-between border-b border-(--dsw-alias-border-l3) px-4 py-2.5 text-xs text-(--dsw-alias-label-secondary)",
			children: [t26, t28]
		});
		$[70] = t26;
		$[71] = t28;
		$[72] = t29;
	} else t29 = $[72];
	let t30;
	if ($[73] !== onOpenThread || $[74] !== runs || $[75] !== t) {
		t30 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "flex flex-col overflow-y-auto @min-[820px]:max-h-[500px]",
			children: runs.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Empty, {
				className: "!min-h-0 !gap-2.5 !py-10",
				title: t("chatRunsEmpty"),
				description: t("chatRunsEmptyDescription"),
				icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ActivityIcon, {
					width: 22,
					height: 22
				})
			}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
				className: "m-0 flex list-none flex-col p-0",
				children: runs.map((run) => {
					const outcome = runOutcomeMeta(run.outcome);
					const suppressionText = suppressionReasonLabel(run.suppressionReason, t);
					return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
						className: "flex flex-col gap-2 border-b border-(--dsw-alias-border-l3) px-4 py-3.5 last:border-b-0",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "flex flex-wrap items-center justify-between gap-2",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "flex flex-wrap items-center gap-1.5",
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
											tone: outcome.tone,
											children: t(outcome.label)
										}),
										run.urgency && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
											tone: run.urgency === "urgent" ? "danger" : "quiet",
											children: t(run.urgency === "urgent" ? "chatRunUrgencyUrgent" : "chatRunUrgencyNormal")
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
											tone: "outline",
											children: triggerReasonLabel(run.triggerReason, t)
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: "text-[11px] leading-4 text-(--dsw-alias-label-tertiary) tabular-nums",
											children: t("chatRunMessagesCount", { count: run.messageCount })
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: "text-[11px] leading-4 text-(--dsw-alias-label-tertiary) tabular-nums",
											children: `${run.durationMs} ms`
										}),
										run.model && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: "font-mono text-[11px] leading-4 text-(--dsw-alias-label-tertiary)",
											children: run.model
										})
									]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-2",
									children: [run.threadId && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
										size: "sm",
										variant: "ghost",
										className: "!h-6 !px-2 !text-[11px]",
										onClick: () => onOpenThread(run.threadId),
										children: t("chatOpenTriggerThread")
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "text-[11px] leading-4 text-(--dsw-alias-label-tertiary) tabular-nums",
										children: formatShortTime(run.startedAt)
									})]
								})]
							}),
							run.title && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: "m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)",
								children: sanitizeChatTitle(run.title)
							}),
							run.summary && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: "m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)",
								children: sanitizeChatText(run.summary)
							}),
							run.keyQuotes && run.keyQuotes.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "flex flex-col gap-1 border-l-2 border-(--dsw-alias-border-l2) pl-2.5 text-xs leading-5 text-(--dsw-alias-label-secondary)",
								children: run.keyQuotes.map(_temp$30)
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "flex flex-wrap items-center gap-2 text-[11px] leading-4 text-(--dsw-alias-label-tertiary)",
								children: [
									suppressionText && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: suppressionText }),
									run.reason && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: run.reason }),
									run.error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "text-(--dsw-alias-state-error-primary)",
										children: run.error
									})
								]
							})
						]
					}, run.id);
				})
			})
		});
		$[73] = onOpenThread;
		$[74] = runs;
		$[75] = t;
		$[76] = t30;
	} else t30 = $[76];
	let t31;
	if ($[77] !== t24 || $[78] !== t29 || $[79] !== t30) {
		t31 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex min-w-0 flex-col",
			children: [
				t24,
				t29,
				t30
			]
		});
		$[77] = t24;
		$[78] = t29;
		$[79] = t30;
		$[80] = t31;
	} else t31 = $[80];
	return t31;
}
function _temp$30(quote) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: `「${sanitizeChatText(quote)}」` }, quote);
}
// src/client/pages/chat/components/observer-rules.tsx
function sameDraft(left, right) {
	return JSON.stringify({
		instructions: left.instructions.trim(),
		focusTopics: left.focusTopics.map((item) => item.trim()).filter(Boolean),
		ignoreTopics: left.ignoreTopics.map((item) => item.trim()).filter(Boolean)
	}) === JSON.stringify({
		instructions: right.instructions.trim(),
		focusTopics: right.focusTopics.map((item) => item.trim()).filter(Boolean),
		ignoreTopics: right.ignoreTopics.map((item) => item.trim()).filter(Boolean)
	});
}
function ObserverRules(t0) {
	const $ = (0, react_compiler_runtime.c)(159);
	const { detail } = t0;
	const { t } = useTranslation();
	const client = (0, _tanstack_react_query.useQueryClient)();
	const baseId = (0, react.useId)();
	const { room, channel, rules } = detail;
	const groupBaseline = {
		instructions: rules.groupCriteria.instructions ?? "",
		focusTopics: [...rules.groupCriteria.focusTopics ?? []],
		ignoreTopics: [...rules.groupCriteria.ignoreTopics ?? []]
	};
	const channelBaseline = {
		instructions: rules.channelCriteria.instructions,
		focusTopics: [...rules.channelCriteria.focusTopics],
		ignoreTopics: [...rules.channelCriteria.ignoreTopics]
	};
	const [groupDraft, setGroupDraft] = (0, react.useState)(null);
	const [channelOpen, setChannelOpen] = (0, react.useState)(false);
	const [channelDraft, setChannelDraft] = (0, react.useState)(null);
	const [notice, setNotice] = (0, react.useState)(null);
	const [errorMessage, setErrorMessage] = (0, react.useState)(null);
	const effectiveGroup = groupDraft ?? {
		...groupBaseline,
		reason: ""
	};
	const effectiveChannel = channelDraft ?? {
		...channelBaseline,
		reason: ""
	};
	const groupDirty = groupDraft !== null && !sameDraft(groupDraft, groupBaseline);
	const channelDirty = channelDraft !== null && !sameDraft(channelDraft, channelBaseline);
	let t1;
	if ($[0] !== effectiveGroup.focusTopics || $[1] !== effectiveGroup.ignoreTopics || $[2] !== effectiveGroup.instructions) {
		t1 = effectiveGroup.instructions.trim().length <= 2e3 && isTopicListValid(effectiveGroup.focusTopics) && isTopicListValid(effectiveGroup.ignoreTopics);
		$[0] = effectiveGroup.focusTopics;
		$[1] = effectiveGroup.ignoreTopics;
		$[2] = effectiveGroup.instructions;
		$[3] = t1;
	} else t1 = $[3];
	const groupValid = t1;
	let t2;
	if ($[4] !== effectiveChannel.focusTopics || $[5] !== effectiveChannel.ignoreTopics || $[6] !== effectiveChannel.instructions) {
		t2 = effectiveChannel.instructions.trim().length <= 2e3 && isTopicListValid(effectiveChannel.focusTopics) && isTopicListValid(effectiveChannel.ignoreTopics);
		$[4] = effectiveChannel.focusTopics;
		$[5] = effectiveChannel.ignoreTopics;
		$[6] = effectiveChannel.instructions;
		$[7] = t2;
	} else t2 = $[7];
	const channelValid = t2;
	let t3;
	if ($[8] !== client) {
		t3 = {
			mutationFn: _temp$29,
			onSettled: () => {
				client.invalidateQueries({ queryKey: keys.chat });
				client.invalidateQueries({ queryKey: keys.channel });
			}
		};
		$[8] = client;
		$[9] = t3;
	} else t3 = $[9];
	const saveMutation = (0, _tanstack_react_query.useMutation)(t3);
	let t4;
	if ($[10] !== channelValid || $[11] !== effectiveChannel || $[12] !== effectiveGroup || $[13] !== groupValid || $[14] !== room.channelId || $[15] !== room.chatId || $[16] !== saveMutation || $[17] !== setChannelDraft || $[18] !== setErrorMessage || $[19] !== setGroupDraft || $[20] !== setNotice || $[21] !== t) {
		t4 = (scope) => {
			const draft = scope === "group" ? effectiveGroup : effectiveChannel;
			if (!(scope === "group" ? groupValid : channelValid) || saveMutation.isPending) return;
			setNotice(null);
			setErrorMessage(null);
			const body_0 = {
				channelId: room.channelId,
				...scope === "group" ? {
					chatId: room.chatId,
					scope: "group"
				} : { scope: "channel" },
				instructions: draft.instructions.trim(),
				replaceFocusTopics: draft.focusTopics.map(_temp2$22).filter(Boolean),
				replaceIgnoreTopics: draft.ignoreTopics.map(_temp3$12).filter(Boolean),
				...draft.reason.trim() ? { reason: draft.reason.trim() } : {}
			};
			saveMutation.mutate(body_0, {
				onSuccess: () => {
					if (scope === "group") setGroupDraft(null);
					else setChannelDraft(null);
					setNotice(t("chatRulesSaved"));
				},
				onError: (error) => {
					const message = error instanceof Error ? error.message : "";
					setErrorMessage(t("chatRulesSaveFailed", { error: message }));
				}
			});
		};
		$[10] = channelValid;
		$[11] = effectiveChannel;
		$[12] = effectiveGroup;
		$[13] = groupValid;
		$[14] = room.channelId;
		$[15] = room.chatId;
		$[16] = saveMutation;
		$[17] = setChannelDraft;
		$[18] = setErrorMessage;
		$[19] = setGroupDraft;
		$[20] = setNotice;
		$[21] = t;
		$[22] = t4;
	} else t4 = $[22];
	const saveScope = t4;
	let t5;
	if ($[23] !== t) {
		t5 = t("chatRulesEffectiveTitle");
		$[23] = t;
		$[24] = t5;
	} else t5 = $[24];
	let t6;
	if ($[25] !== t5) {
		t6 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", {
			className: "m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)",
			children: t5
		});
		$[25] = t5;
		$[26] = t6;
	} else t6 = $[26];
	let t7;
	if ($[27] !== t) {
		t7 = t("chatRulesEffectiveDescription");
		$[27] = t;
		$[28] = t7;
	} else t7 = $[28];
	let t8;
	if ($[29] !== t7) {
		t8 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)",
			children: t7
		});
		$[29] = t7;
		$[30] = t8;
	} else t8 = $[30];
	let t9;
	if ($[31] !== t6 || $[32] !== t8) {
		t9 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [t6, t8] });
		$[31] = t6;
		$[32] = t8;
		$[33] = t9;
	} else t9 = $[33];
	let t10;
	if ($[34] !== t) {
		t10 = t("channelChatObserverFocusTopics");
		$[34] = t;
		$[35] = t10;
	} else t10 = $[35];
	let t11;
	if ($[36] !== t10) {
		t11 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "text-[11px] leading-4 font-medium text-(--dsw-alias-label-secondary)",
			children: t10
		});
		$[36] = t10;
		$[37] = t11;
	} else t11 = $[37];
	let t12;
	if ($[38] !== rules.inheritedFocusTopics || $[39] !== t) {
		let t13;
		if ($[41] !== t) {
			t13 = (topic) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				className: "inline-flex items-center gap-1 rounded-md border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-2 py-0.5 text-xs text-(--dsw-alias-label-primary)",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: topic }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "text-[10px] text-(--dsw-alias-label-tertiary)",
					children: t("chatRulesInheritedTag")
				})]
			}, `inh-f-${topic}`);
			$[41] = t;
			$[42] = t13;
		} else t13 = $[42];
		t12 = rules.inheritedFocusTopics.map(t13);
		$[38] = rules.inheritedFocusTopics;
		$[39] = t;
		$[40] = t12;
	} else t12 = $[40];
	let t13;
	if ($[43] !== rules.ownFocusTopics || $[44] !== t) {
		let t14;
		if ($[46] !== t) {
			t14 = (topic_0) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				className: "inline-flex items-center gap-1 rounded-md border border-(--dsw-alias-state-business-primary) bg-(--dsw-alias-card-fill) px-2 py-0.5 text-xs text-(--dsw-alias-label-primary)",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: topic_0 }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "text-[10px] text-(--dsw-alias-state-business-primary)",
					children: t("chatRulesGroupOwnTag")
				})]
			}, `own-f-${topic_0}`);
			$[46] = t;
			$[47] = t14;
		} else t14 = $[47];
		t13 = rules.ownFocusTopics.map(t14);
		$[43] = rules.ownFocusTopics;
		$[44] = t;
		$[45] = t13;
	} else t13 = $[45];
	let t14;
	if ($[48] !== rules.inheritedFocusTopics.length || $[49] !== rules.ownFocusTopics.length || $[50] !== t) {
		t14 = rules.inheritedFocusTopics.length === 0 && rules.ownFocusTopics.length === 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "text-xs text-(--dsw-alias-label-tertiary)",
			children: t("chatRulesEmptyList")
		});
		$[48] = rules.inheritedFocusTopics.length;
		$[49] = rules.ownFocusTopics.length;
		$[50] = t;
		$[51] = t14;
	} else t14 = $[51];
	let t15;
	if ($[52] !== t12 || $[53] !== t13 || $[54] !== t14) {
		t15 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-wrap items-center gap-1.5",
			children: [
				t12,
				t13,
				t14
			]
		});
		$[52] = t12;
		$[53] = t13;
		$[54] = t14;
		$[55] = t15;
	} else t15 = $[55];
	let t16;
	if ($[56] !== t11 || $[57] !== t15) {
		t16 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-col gap-1.5",
			children: [t11, t15]
		});
		$[56] = t11;
		$[57] = t15;
		$[58] = t16;
	} else t16 = $[58];
	let t17;
	if ($[59] !== t) {
		t17 = t("channelChatObserverIgnoreTopics");
		$[59] = t;
		$[60] = t17;
	} else t17 = $[60];
	let t18;
	if ($[61] !== t17) {
		t18 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "text-[11px] leading-4 font-medium text-(--dsw-alias-label-secondary)",
			children: t17
		});
		$[61] = t17;
		$[62] = t18;
	} else t18 = $[62];
	let t19;
	if ($[63] !== rules.inheritedIgnoreTopics || $[64] !== t) {
		let t20;
		if ($[66] !== t) {
			t20 = (topic_1) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				className: "inline-flex items-center gap-1 rounded-md border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-2 py-0.5 text-xs text-(--dsw-alias-label-secondary)",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: topic_1 }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "text-[10px] text-(--dsw-alias-label-tertiary)",
					children: t("chatRulesInheritedTag")
				})]
			}, `inh-i-${topic_1}`);
			$[66] = t;
			$[67] = t20;
		} else t20 = $[67];
		t19 = rules.inheritedIgnoreTopics.map(t20);
		$[63] = rules.inheritedIgnoreTopics;
		$[64] = t;
		$[65] = t19;
	} else t19 = $[65];
	let t20;
	if ($[68] !== rules.ownIgnoreTopics || $[69] !== t) {
		let t21;
		if ($[71] !== t) {
			t21 = (topic_2) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				className: "inline-flex items-center gap-1 rounded-md border border-(--dsw-alias-border-l2) bg-(--dsw-alias-card-fill) px-2 py-0.5 text-xs text-(--dsw-alias-label-primary)",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: topic_2 }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "text-[10px] text-(--dsw-alias-state-business-primary)",
					children: t("chatRulesGroupOwnTag")
				})]
			}, `own-i-${topic_2}`);
			$[71] = t;
			$[72] = t21;
		} else t21 = $[72];
		t20 = rules.ownIgnoreTopics.map(t21);
		$[68] = rules.ownIgnoreTopics;
		$[69] = t;
		$[70] = t20;
	} else t20 = $[70];
	let t21;
	if ($[73] !== rules.inheritedIgnoreTopics.length || $[74] !== rules.ownIgnoreTopics.length || $[75] !== t) {
		t21 = rules.inheritedIgnoreTopics.length === 0 && rules.ownIgnoreTopics.length === 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "text-xs text-(--dsw-alias-label-tertiary)",
			children: t("chatRulesEmptyList")
		});
		$[73] = rules.inheritedIgnoreTopics.length;
		$[74] = rules.ownIgnoreTopics.length;
		$[75] = t;
		$[76] = t21;
	} else t21 = $[76];
	let t22;
	if ($[77] !== t19 || $[78] !== t20 || $[79] !== t21) {
		t22 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-wrap items-center gap-1.5",
			children: [
				t19,
				t20,
				t21
			]
		});
		$[77] = t19;
		$[78] = t20;
		$[79] = t21;
		$[80] = t22;
	} else t22 = $[80];
	let t23;
	if ($[81] !== t18 || $[82] !== t22) {
		t23 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-col gap-1.5",
			children: [t18, t22]
		});
		$[81] = t18;
		$[82] = t22;
		$[83] = t23;
	} else t23 = $[83];
	let t24;
	if ($[84] !== t16 || $[85] !== t23) {
		t24 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "grid gap-3 @min-[600px]:grid-cols-2",
			children: [t16, t23]
		});
		$[84] = t16;
		$[85] = t23;
		$[86] = t24;
	} else t24 = $[86];
	let t25;
	if ($[87] !== rules.effectiveCriteria.instructions) {
		t25 = rules.effectiveCriteria.instructions && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "m-0 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-3 py-2 text-xs leading-5 whitespace-pre-wrap text-(--dsw-alias-label-secondary)",
			children: rules.effectiveCriteria.instructions
		});
		$[87] = rules.effectiveCriteria.instructions;
		$[88] = t25;
	} else t25 = $[88];
	let t26;
	if ($[89] !== t24 || $[90] !== t25 || $[91] !== t9) {
		t26 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
			className: "flex flex-col gap-3 px-4 py-4",
			children: [
				t9,
				t24,
				t25
			]
		});
		$[89] = t24;
		$[90] = t25;
		$[91] = t9;
		$[92] = t26;
	} else t26 = $[92];
	let t27;
	if ($[93] !== notice) {
		t27 = notice && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "status",
			className: "m-0 px-4 py-2 text-xs leading-5 text-(--dsw-alias-label-secondary)",
			children: notice
		});
		$[93] = notice;
		$[94] = t27;
	} else t27 = $[94];
	let t28;
	if ($[95] !== errorMessage) {
		t28 = errorMessage && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			className: "m-0 px-4 py-2 text-xs leading-5 text-(--dsw-alias-state-error-primary)",
			children: errorMessage
		});
		$[95] = errorMessage;
		$[96] = t28;
	} else t28 = $[96];
	let t29;
	if ($[97] !== baseId || $[98] !== effectiveGroup || $[99] !== groupDirty || $[100] !== groupValid || $[101] !== room.scope || $[102] !== saveMutation || $[103] !== saveScope || $[104] !== setGroupDraft || $[105] !== t) {
		t29 = room.scope === "group" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
			className: "flex flex-col gap-3 px-4 py-4",
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", {
					className: "m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)",
					children: t("chatRulesGroupSectionTitle")
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: "m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)",
					children: t("chatRulesGroupSectionDescription")
				})] }),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "grid gap-3 @min-[600px]:grid-cols-2",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "flex flex-col gap-1.5",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							id: `${baseId}-g-focus-label`,
							className: "text-xs font-medium text-(--dsw-alias-label-primary)",
							children: t("channelChatObserverFocusTopics")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ObserverTopicList, {
							id: `${baseId}-g-focus`,
							value: effectiveGroup.focusTopics,
							disabled: saveMutation.isPending,
							describedBy: `${baseId}-g-focus-label`,
							onChange: (focusTopics) => setGroupDraft({
								...effectiveGroup,
								focusTopics
							})
						})]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "flex flex-col gap-1.5",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							id: `${baseId}-g-ignore-label`,
							className: "text-xs font-medium text-(--dsw-alias-label-primary)",
							children: t("channelChatObserverIgnoreTopics")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ObserverTopicList, {
							id: `${baseId}-g-ignore`,
							value: effectiveGroup.ignoreTopics,
							disabled: saveMutation.isPending,
							describedBy: `${baseId}-g-ignore-label`,
							onChange: (ignoreTopics) => setGroupDraft({
								...effectiveGroup,
								ignoreTopics
							})
						})]
					})]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "flex flex-col gap-1.5",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
						htmlFor: `${baseId}-g-inst`,
						className: "text-xs font-medium text-(--dsw-alias-label-primary)",
						children: t("channelChatObserverInstructions")
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
						id: `${baseId}-g-inst`,
						rows: 2,
						maxLength: 2e3,
						value: effectiveGroup.instructions,
						disabled: saveMutation.isPending,
						placeholder: t("channelChatGroupObserverInstructionsPlaceholder"),
						onChange: (event) => setGroupDraft({
							...effectiveGroup,
							instructions: event.target.value
						}),
						className: "min-h-[56px] w-full resize-y rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-2.5 py-1.5 font-[inherit] text-xs leading-5 text-(--dsw-alias-label-primary) outline-none transition-colors placeholder:text-(--dsw-alias-label-dimmed) focus:border-(--dsw-alias-state-business-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)"
					})]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap items-end gap-2.5",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "min-w-48 flex-1",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
							htmlFor: `${baseId}-g-reason`,
							className: "mb-1 block text-[11px] leading-4 text-(--dsw-alias-label-secondary)",
							children: t("chatRulesReasonLabel")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
							id: `${baseId}-g-reason`,
							value: effectiveGroup.reason,
							disabled: saveMutation.isPending,
							placeholder: t("chatRulesReasonPlaceholder"),
							className: "!text-xs",
							onChange: (event_0) => setGroupDraft({
								...effectiveGroup,
								reason: event_0.target.value
							})
						})]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-2",
						children: [groupDirty && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
							size: "sm",
							variant: "ghost",
							disabled: saveMutation.isPending,
							onClick: () => setGroupDraft(null),
							children: t("settingCancel")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
							size: "sm",
							variant: "primary",
							disabled: !groupDirty || !groupValid || saveMutation.isPending,
							onClick: () => saveScope("group"),
							children: saveMutation.isPending ? t("chatRulesSaving") : t("chatRulesSaveGroup")
						})]
					})]
				})
			]
		});
		$[97] = baseId;
		$[98] = effectiveGroup;
		$[99] = groupDirty;
		$[100] = groupValid;
		$[101] = room.scope;
		$[102] = saveMutation;
		$[103] = saveScope;
		$[104] = setGroupDraft;
		$[105] = t;
		$[106] = t29;
	} else t29 = $[106];
	const t30 = `${baseId}-ch-panel`;
	let t31;
	if ($[107] !== setChannelOpen) {
		t31 = () => setChannelOpen(_temp4$6);
		$[107] = setChannelOpen;
		$[108] = t31;
	} else t31 = $[108];
	const t32 = `flex-none text-(--dsw-alias-label-tertiary) transition-transform duration-120 ${channelOpen ? "" : "-rotate-90"}`;
	let t33;
	if ($[109] !== t32) {
		t33 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconChevronDownOutlineRegular, {
			size: 14,
			className: t32
		});
		$[109] = t32;
		$[110] = t33;
	} else t33 = $[110];
	let t34;
	if ($[111] !== channel.name || $[112] !== t) {
		t34 = t("chatRulesChannelSectionTitle", { channel: channel.name });
		$[111] = channel.name;
		$[112] = t;
		$[113] = t34;
	} else t34 = $[113];
	let t35;
	if ($[114] !== t34) {
		t35 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t34 });
		$[114] = t34;
		$[115] = t35;
	} else t35 = $[115];
	let t36;
	if ($[116] !== t33 || $[117] !== t35) {
		t36 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
			className: "inline-flex items-center gap-1.5 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)",
			children: [t33, t35]
		});
		$[116] = t33;
		$[117] = t35;
		$[118] = t36;
	} else t36 = $[118];
	let t37;
	if ($[119] !== t) {
		t37 = t("chatRulesScopeChannel");
		$[119] = t;
		$[120] = t37;
	} else t37 = $[120];
	let t38;
	if ($[121] !== t37) {
		t38 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "text-[11px] text-(--dsw-alias-label-tertiary)",
			children: t37
		});
		$[121] = t37;
		$[122] = t38;
	} else t38 = $[122];
	let t39;
	if ($[123] !== channelOpen || $[124] !== t30 || $[125] !== t31 || $[126] !== t36 || $[127] !== t38) {
		t39 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
			type: "button",
			"aria-expanded": channelOpen,
			"aria-controls": t30,
			onClick: t31,
			className: "flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border-0 bg-transparent px-1 py-1 text-left outline-none hover:bg-(--dsw-alias-interactive-bg-hover) focus-visible:ring-2 focus-visible:ring-(--dsw-alias-state-business-primary)",
			children: [t36, t38]
		});
		$[123] = channelOpen;
		$[124] = t30;
		$[125] = t31;
		$[126] = t36;
		$[127] = t38;
		$[128] = t39;
	} else t39 = $[128];
	let t40;
	if ($[129] !== baseId || $[130] !== channelDirty || $[131] !== channelOpen || $[132] !== channelValid || $[133] !== effectiveChannel || $[134] !== saveMutation || $[135] !== saveScope || $[136] !== setChannelDraft || $[137] !== t) {
		t40 = channelOpen && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			id: `${baseId}-ch-panel`,
			className: "flex flex-col gap-3 px-1",
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: "m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)",
					children: t("chatRulesChannelSectionDescription")
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "grid gap-3 @min-[600px]:grid-cols-2",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "flex flex-col gap-1.5",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							id: `${baseId}-c-focus-label`,
							className: "text-xs font-medium text-(--dsw-alias-label-primary)",
							children: t("channelChatObserverFocusTopics")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ObserverTopicList, {
							id: `${baseId}-c-focus`,
							value: effectiveChannel.focusTopics,
							disabled: saveMutation.isPending,
							describedBy: `${baseId}-c-focus-label`,
							onChange: (focusTopics_0) => setChannelDraft({
								...effectiveChannel,
								focusTopics: focusTopics_0
							})
						})]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "flex flex-col gap-1.5",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							id: `${baseId}-c-ignore-label`,
							className: "text-xs font-medium text-(--dsw-alias-label-primary)",
							children: t("channelChatObserverIgnoreTopics")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ObserverTopicList, {
							id: `${baseId}-c-ignore`,
							value: effectiveChannel.ignoreTopics,
							disabled: saveMutation.isPending,
							describedBy: `${baseId}-c-ignore-label`,
							onChange: (ignoreTopics_0) => setChannelDraft({
								...effectiveChannel,
								ignoreTopics: ignoreTopics_0
							})
						})]
					})]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "flex flex-col gap-1.5",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
						htmlFor: `${baseId}-c-inst`,
						className: "text-xs font-medium text-(--dsw-alias-label-primary)",
						children: t("channelChatObserverInstructions")
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
						id: `${baseId}-c-inst`,
						rows: 2,
						maxLength: 2e3,
						value: effectiveChannel.instructions,
						disabled: saveMutation.isPending,
						placeholder: t("channelChatObserverInstructionsPlaceholder"),
						onChange: (event_1) => setChannelDraft({
							...effectiveChannel,
							instructions: event_1.target.value
						}),
						className: "min-h-[56px] w-full resize-y rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-2.5 py-1.5 font-[inherit] text-xs leading-5 text-(--dsw-alias-label-primary) outline-none transition-colors placeholder:text-(--dsw-alias-label-dimmed) focus:border-(--dsw-alias-state-business-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)"
					})]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap items-end gap-2.5",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "min-w-48 flex-1",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
							htmlFor: `${baseId}-c-reason`,
							className: "mb-1 block text-[11px] leading-4 text-(--dsw-alias-label-secondary)",
							children: t("chatRulesReasonLabel")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
							id: `${baseId}-c-reason`,
							value: effectiveChannel.reason,
							disabled: saveMutation.isPending,
							placeholder: t("chatRulesReasonPlaceholder"),
							className: "!text-xs",
							onChange: (event_2) => setChannelDraft({
								...effectiveChannel,
								reason: event_2.target.value
							})
						})]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-2",
						children: [channelDirty && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
							size: "sm",
							variant: "ghost",
							disabled: saveMutation.isPending,
							onClick: () => setChannelDraft(null),
							children: t("settingCancel")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
							size: "sm",
							variant: "primary",
							disabled: !channelDirty || !channelValid || saveMutation.isPending,
							onClick: () => saveScope("channel"),
							children: saveMutation.isPending ? t("chatRulesSaving") : t("chatRulesSaveChannel")
						})]
					})]
				})
			]
		});
		$[129] = baseId;
		$[130] = channelDirty;
		$[131] = channelOpen;
		$[132] = channelValid;
		$[133] = effectiveChannel;
		$[134] = saveMutation;
		$[135] = saveScope;
		$[136] = setChannelDraft;
		$[137] = t;
		$[138] = t40;
	} else t40 = $[138];
	let t41;
	if ($[139] !== t39 || $[140] !== t40) {
		t41 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
			className: "flex flex-col gap-3 px-4 py-3.5",
			children: [t39, t40]
		});
		$[139] = t39;
		$[140] = t40;
		$[141] = t41;
	} else t41 = $[141];
	let t42;
	if ($[142] !== t) {
		t42 = t("chatRulesChangesTitle");
		$[142] = t;
		$[143] = t42;
	} else t42 = $[143];
	let t43;
	if ($[144] !== t42) {
		t43 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", {
			className: "m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)",
			children: t42
		});
		$[144] = t42;
		$[145] = t43;
	} else t43 = $[145];
	let t44;
	if ($[146] !== rules.changes || $[147] !== t) {
		t44 = rules.changes.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "m-0 text-xs text-(--dsw-alias-label-tertiary)",
			children: t("chatRulesChangesEmpty")
		}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
			className: "m-0 flex list-none flex-col divide-y divide-(--dsw-alias-border-l3) rounded-xl border border-(--dsw-alias-border-l3) p-0",
			children: rules.changes.slice(0, 15).map((change) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
				className: "flex flex-col gap-1 px-3 py-2.5",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center justify-between gap-2",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-center gap-1.5",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
								tone: change.actor === "main" ? "info" : "neutral",
								children: t(change.actor === "main" ? "chatRulesActorMain" : "chatRulesActorHuman")
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
								tone: "quiet",
								children: t(change.scope === "group" ? "chatRulesScopeGroup" : "chatRulesScopeChannel")
							})]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "text-[11px] leading-4 text-(--dsw-alias-label-tertiary) tabular-nums",
							children: formatShortTime(change.at)
						})]
					}),
					change.reason && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: "m-0 text-xs leading-5 text-(--dsw-alias-label-primary)",
						children: change.reason
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] leading-4 text-(--dsw-alias-label-secondary)",
						children: [change.after.focusTopics && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: `${t("channelChatObserverFocusTopics")}：${change.after.focusTopics.join("、") || t("chatRulesEmptyList")}` }), change.after.ignoreTopics && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: `${t("channelChatObserverIgnoreTopics")}：${change.after.ignoreTopics.join("、") || t("chatRulesEmptyList")}` })]
					})
				]
			}, change.id))
		});
		$[146] = rules.changes;
		$[147] = t;
		$[148] = t44;
	} else t44 = $[148];
	let t45;
	if ($[149] !== t43 || $[150] !== t44) {
		t45 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
			className: "flex flex-col gap-2.5 px-4 py-4",
			children: [t43, t44]
		});
		$[149] = t43;
		$[150] = t44;
		$[151] = t45;
	} else t45 = $[151];
	let t46;
	if ($[152] !== t26 || $[153] !== t27 || $[154] !== t28 || $[155] !== t29 || $[156] !== t41 || $[157] !== t45) {
		t46 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex min-w-0 flex-col divide-y divide-(--dsw-alias-border-l3)",
			children: [
				t26,
				t27,
				t28,
				t29,
				t41,
				t45
			]
		});
		$[152] = t26;
		$[153] = t27;
		$[154] = t28;
		$[155] = t29;
		$[156] = t41;
		$[157] = t45;
		$[158] = t46;
	} else t46 = $[158];
	return t46;
}
function _temp4$6(open) {
	return !open;
}
function _temp3$12(item_0) {
	return item_0.trim();
}
function _temp2$22(item) {
	return item.trim();
}
function _temp$29(body) {
	return patchApiSupermeshChatObserverCriteria(body);
}
// src/client/components/compact-id.tsx
function CompactId({ value, label, head, tail, maxLength, copyable = false, mono = true, className = "" }) {
	const { t } = useTranslation();
	const [copied, setCopied] = (0, react.useState)(false);
	const timerRef = (0, react.useRef)(null);
	(0, react.useEffect)(() => {
		return () => {
			if (timerRef.current) clearTimeout(timerRef.current);
		};
	}, []);
	const display = label ?? middleEllipsis(value, head !== void 0 && tail !== void 0 ? {
		head,
		tail,
		...maxLength !== void 0 ? { maxLength } : {}
	} : maxLength ?? 20);
	const handleCopy = () => {
		navigator.clipboard?.writeText(value).then(() => {
			setCopied(true);
			if (timerRef.current) clearTimeout(timerRef.current);
			timerRef.current = setTimeout(() => {
				setCopied(false);
				timerRef.current = null;
			}, 1500);
		}).catch(() => void 0);
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
		className: `inline-flex max-w-full items-center gap-1.5 whitespace-nowrap ${className}`.trim(),
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("code", {
			title: value,
			className: `${mono ? "font-mono" : "font-sans"} whitespace-nowrap`,
			children: display
		}), copyable && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
			type: "button",
			title: copied ? t("copiedIdentifier") : value,
			"aria-label": t(copied ? "copiedIdentifier" : "copyIdentifier"),
			onClick: handleCopy,
			className: "cursor-pointer rounded border border-(--dsw-alias-border-l3) bg-transparent px-1.5 py-0.5 font-sans text-[10px] leading-3 text-(--dsw-alias-label-tertiary) transition-colors hover:bg-(--dsw-alias-interactive-bg-hover) hover:text-(--dsw-alias-label-primary)",
			children: t(copied ? "copiedIdentifier" : "copyIdentifier")
		})]
	});
}
// src/client/pages/chat/components/room-header.tsx
function RoomHeader(t0) {
	const $ = (0, react_compiler_runtime.c)(89);
	const { detail, subTab, observing, observeFeedback, observeError, onSubTabChange, onObserveNow, onBack } = t0;
	const { t } = useTranslation();
	const t1 = (0, react.useId)();
	let t2;
	if ($[0] !== t1) {
		t2 = t1.replaceAll(":", "");
		$[0] = t1;
		$[1] = t2;
	} else t2 = $[1];
	const baseId = t2;
	const { room, policy } = detail;
	const Icon = room.channelId === "feishu" ? FeishuIcon : QQIcon;
	let t3;
	if ($[2] !== room || $[3] !== t) {
		t3 = formatChatRoomTitle(room, t);
		$[2] = room;
		$[3] = t;
		$[4] = t3;
	} else t3 = $[4];
	const roomTitle = t3;
	const canObserve = room.scope === "group" && room.live.bufferedCount > 0 && !observing && room.live.phase !== "evaluating";
	let t4;
	if ($[5] !== t) {
		t4 = t("chatSubTabMessages");
		$[5] = t;
		$[6] = t4;
	} else t4 = $[6];
	const t5 = `${t4} (${detail.totalMessages})`;
	const t6 = `${baseId}-messages`;
	const t7 = `${baseId}-panel`;
	let t8;
	if ($[7] !== t5 || $[8] !== t6 || $[9] !== t7) {
		t8 = {
			value: "messages",
			label: t5,
			id: t6,
			panelId: t7
		};
		$[7] = t5;
		$[8] = t6;
		$[9] = t7;
		$[10] = t8;
	} else t8 = $[10];
	let t9;
	if ($[11] !== t) {
		t9 = t("chatSubTabObserver");
		$[11] = t;
		$[12] = t9;
	} else t9 = $[12];
	const t10 = `${t9} (${detail.runs.length})`;
	const t11 = `${baseId}-observer`;
	const t12 = `${baseId}-panel`;
	let t13;
	if ($[13] !== t10 || $[14] !== t11 || $[15] !== t12) {
		t13 = {
			value: "observer",
			label: t10,
			id: t11,
			panelId: t12
		};
		$[13] = t10;
		$[14] = t11;
		$[15] = t12;
		$[16] = t13;
	} else t13 = $[16];
	let t14;
	if ($[17] !== t) {
		t14 = t("chatSubTabRules");
		$[17] = t;
		$[18] = t14;
	} else t14 = $[18];
	const t15 = `${baseId}-rules`;
	const t16 = `${baseId}-panel`;
	let t17;
	if ($[19] !== t14 || $[20] !== t15 || $[21] !== t16) {
		t17 = {
			value: "rules",
			label: t14,
			id: t15,
			panelId: t16
		};
		$[19] = t14;
		$[20] = t15;
		$[21] = t16;
		$[22] = t17;
	} else t17 = $[22];
	let t18;
	if ($[23] !== t13 || $[24] !== t17 || $[25] !== t8) {
		t18 = [
			t8,
			t13,
			t17
		];
		$[23] = t13;
		$[24] = t17;
		$[25] = t8;
		$[26] = t18;
	} else t18 = $[26];
	const subTabs = t18;
	let t19;
	if ($[27] !== t) {
		t19 = t("chatBackToList");
		$[27] = t;
		$[28] = t19;
	} else t19 = $[28];
	let t20;
	if ($[29] === Symbol.for("react.memo_cache_sentinel")) {
		t20 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ArrowLeftIcon, {
			width: 14,
			height: 14
		});
		$[29] = t20;
	} else t20 = $[29];
	let t21;
	if ($[30] !== onBack || $[31] !== t19) {
		t21 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
			type: "button",
			onClick: onBack,
			className: "inline-flex size-7 cursor-pointer items-center justify-center rounded-md border border-(--dsw-alias-border-l3) bg-transparent text-(--dsw-alias-label-secondary) hover:bg-(--dsw-alias-interactive-bg-hover) @min-[820px]:hidden",
			"aria-label": t19,
			children: t20
		});
		$[30] = onBack;
		$[31] = t19;
		$[32] = t21;
	} else t21 = $[32];
	let t22;
	if ($[33] !== Icon) {
		t22 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Icon, {
			width: 16,
			height: 16,
			className: "shrink-0"
		});
		$[33] = Icon;
		$[34] = t22;
	} else t22 = $[34];
	let t23;
	if ($[35] !== roomTitle.text || $[36] !== roomTitle.title) {
		t23 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
			title: roomTitle.title,
			className: "m-0 min-w-0 truncate text-sm leading-5 font-semibold text-(--dsw-alias-label-primary)",
			children: roomTitle.text
		});
		$[35] = roomTitle.text;
		$[36] = roomTitle.title;
		$[37] = t23;
	} else t23 = $[37];
	let t24;
	if ($[38] !== room.scope || $[39] !== t) {
		t24 = room.scope === "direct" ? t("chatRoomScopeDirect") : t("chatRoomScopeGroup");
		$[38] = room.scope;
		$[39] = t;
		$[40] = t24;
	} else t24 = $[40];
	let t25;
	if ($[41] !== t24) {
		t25 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
			tone: "quiet",
			children: t24
		});
		$[41] = t24;
		$[42] = t25;
	} else t25 = $[42];
	let t26;
	if ($[43] !== t21 || $[44] !== t22 || $[45] !== t23 || $[46] !== t25) {
		t26 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-wrap items-center gap-2",
			children: [
				t21,
				t22,
				t23,
				t25
			]
		});
		$[43] = t21;
		$[44] = t22;
		$[45] = t23;
		$[46] = t25;
		$[47] = t26;
	} else t26 = $[47];
	let t27;
	if ($[48] !== room.chatId) {
		t27 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CompactId, {
			value: room.chatId,
			head: 8,
			tail: 7,
			copyable: true
		});
		$[48] = room.chatId;
		$[49] = t27;
	} else t27 = $[49];
	let t28;
	if ($[50] !== policy || $[51] !== room.scope || $[52] !== t) {
		t28 = room.scope === "group" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "tabular-nums",
			children: t("chatRulesPolicyHint", {
				count: policy.passiveMessageCount,
				interval: policy.passiveIntervalSeconds,
				quiet: policy.observer.quietSeconds,
				forceCount: policy.observer.forceMessageCount,
				forceWait: policy.observer.forceWaitSeconds,
				cooldown: policy.observer.cooldownSeconds
			})
		});
		$[50] = policy;
		$[51] = room.scope;
		$[52] = t;
		$[53] = t28;
	} else t28 = $[53];
	let t29;
	if ($[54] !== room.live.nextEvaluateAt || $[55] !== t) {
		t29 = room.live.nextEvaluateAt && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "tabular-nums",
			children: t("chatStatNextEvaluate", { time: formatShortTime(room.live.nextEvaluateAt) })
		});
		$[54] = room.live.nextEvaluateAt;
		$[55] = t;
		$[56] = t29;
	} else t29 = $[56];
	let t30;
	if ($[57] !== t27 || $[58] !== t28 || $[59] !== t29) {
		t30 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] leading-4 text-(--dsw-alias-label-tertiary)",
			children: [
				t27,
				t28,
				t29
			]
		});
		$[57] = t27;
		$[58] = t28;
		$[59] = t29;
		$[60] = t30;
	} else t30 = $[60];
	let t31;
	if ($[61] !== t26 || $[62] !== t30) {
		t31 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex min-w-0 flex-1 flex-col gap-1",
			children: [t26, t30]
		});
		$[61] = t26;
		$[62] = t30;
		$[63] = t31;
	} else t31 = $[63];
	let t32;
	if ($[64] !== canObserve || $[65] !== observing || $[66] !== onObserveNow || $[67] !== room.live.bufferedCount || $[68] !== room.live.phase || $[69] !== room.scope || $[70] !== t) {
		t32 = room.scope === "group" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "flex shrink-0 items-center gap-2",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
				size: "sm",
				variant: "outline",
				disabled: !canObserve,
				title: room.live.bufferedCount === 0 ? t("chatObserveEmptyBuffer") : void 0,
				onClick: onObserveNow,
				children: observing || room.live.phase === "evaluating" ? t("chatObservingNow") : t("chatObserveNow")
			})
		});
		$[64] = canObserve;
		$[65] = observing;
		$[66] = onObserveNow;
		$[67] = room.live.bufferedCount;
		$[68] = room.live.phase;
		$[69] = room.scope;
		$[70] = t;
		$[71] = t32;
	} else t32 = $[71];
	let t33;
	if ($[72] !== t31 || $[73] !== t32) {
		t33 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-wrap items-start justify-between gap-3",
			children: [t31, t32]
		});
		$[72] = t31;
		$[73] = t32;
		$[74] = t33;
	} else t33 = $[74];
	let t34;
	if ($[75] !== observeFeedback) {
		t34 = observeFeedback && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "status",
			className: "m-0 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-3 py-1.5 text-xs leading-5 text-(--dsw-alias-label-secondary)",
			children: observeFeedback
		});
		$[75] = observeFeedback;
		$[76] = t34;
	} else t34 = $[76];
	let t35;
	if ($[77] !== observeError) {
		t35 = observeError && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			className: "m-0 rounded-lg border border-(--dsw-alias-state-error-primary) px-3 py-1.5 text-xs leading-5 text-(--dsw-alias-state-error-primary)",
			children: observeError
		});
		$[77] = observeError;
		$[78] = t35;
	} else t35 = $[78];
	let t36;
	if ($[79] !== onSubTabChange || $[80] !== roomTitle.text || $[81] !== subTab || $[82] !== subTabs) {
		t36 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "w-full overflow-x-auto",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.SegmentedTabs, {
				size: "sm",
				items: subTabs,
				value: subTab,
				onChange: onSubTabChange,
				label: roomTitle.text,
				className: "w-fit"
			})
		});
		$[79] = onSubTabChange;
		$[80] = roomTitle.text;
		$[81] = subTab;
		$[82] = subTabs;
		$[83] = t36;
	} else t36 = $[83];
	let t37;
	if ($[84] !== t33 || $[85] !== t34 || $[86] !== t35 || $[87] !== t36) {
		t37 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
			className: "flex flex-col gap-3 border-b border-(--dsw-alias-border-l3) px-4 py-3.5",
			children: [
				t33,
				t34,
				t35,
				t36
			]
		});
		$[84] = t33;
		$[85] = t34;
		$[86] = t35;
		$[87] = t36;
		$[88] = t37;
	} else t37 = $[88];
	return t37;
}
// src/client/pages/chat/components/room-list.tsx
function RoomList(t0) {
	const $ = (0, react_compiler_runtime.c)(85);
	const { rooms, selected, channelFilter, scopeFilter, query, loading, error, onChannelFilterChange, onScopeFilterChange, onQueryChange, onSelect, onOpenChannels } = t0;
	const { t } = useTranslation();
	const t1 = (0, react.useId)();
	let t2;
	if ($[0] !== t1) {
		t2 = t1.replaceAll(":", "");
		$[0] = t1;
		$[1] = t2;
	} else t2 = $[1];
	const baseId = t2;
	let t3;
	if ($[2] !== t) {
		t3 = t("chatFilterAllChannels");
		$[2] = t;
		$[3] = t3;
	} else t3 = $[3];
	const t4 = `${baseId}-ch-all`;
	const t5 = `${baseId}-list`;
	let t6;
	if ($[4] !== t3 || $[5] !== t4 || $[6] !== t5) {
		t6 = {
			value: "all",
			label: t3,
			id: t4,
			panelId: t5
		};
		$[4] = t3;
		$[5] = t4;
		$[6] = t5;
		$[7] = t6;
	} else t6 = $[7];
	const t7 = `${baseId}-ch-feishu`;
	const t8 = `${baseId}-list`;
	let t9;
	if ($[8] !== t7 || $[9] !== t8) {
		t9 = {
			value: "feishu",
			label: "飞书",
			id: t7,
			panelId: t8
		};
		$[8] = t7;
		$[9] = t8;
		$[10] = t9;
	} else t9 = $[10];
	const t10 = `${baseId}-ch-qq`;
	const t11 = `${baseId}-list`;
	let t12;
	if ($[11] !== t10 || $[12] !== t11) {
		t12 = {
			value: "qq",
			label: "QQ",
			id: t10,
			panelId: t11
		};
		$[11] = t10;
		$[12] = t11;
		$[13] = t12;
	} else t12 = $[13];
	let t13;
	if ($[14] !== t12 || $[15] !== t6 || $[16] !== t9) {
		t13 = [
			t6,
			t9,
			t12
		];
		$[14] = t12;
		$[15] = t6;
		$[16] = t9;
		$[17] = t13;
	} else t13 = $[17];
	const channelTabs = t13;
	let t14;
	if ($[18] !== t) {
		t14 = t("chatScopeGroupOnly");
		$[18] = t;
		$[19] = t14;
	} else t14 = $[19];
	const t15 = `${baseId}-sc-group`;
	const t16 = `${baseId}-list`;
	let t17;
	if ($[20] !== t14 || $[21] !== t15 || $[22] !== t16) {
		t17 = {
			value: "group",
			label: t14,
			id: t15,
			panelId: t16
		};
		$[20] = t14;
		$[21] = t15;
		$[22] = t16;
		$[23] = t17;
	} else t17 = $[23];
	let t18;
	if ($[24] !== t) {
		t18 = t("chatScopeAll");
		$[24] = t;
		$[25] = t18;
	} else t18 = $[25];
	const t19 = `${baseId}-sc-all`;
	const t20 = `${baseId}-list`;
	let t21;
	if ($[26] !== t18 || $[27] !== t19 || $[28] !== t20) {
		t21 = {
			value: "all",
			label: t18,
			id: t19,
			panelId: t20
		};
		$[26] = t18;
		$[27] = t19;
		$[28] = t20;
		$[29] = t21;
	} else t21 = $[29];
	let t22;
	if ($[30] !== t17 || $[31] !== t21) {
		t22 = [t17, t21];
		$[30] = t17;
		$[31] = t21;
		$[32] = t22;
	} else t22 = $[32];
	const scopeTabs = t22;
	let t23;
	if ($[33] !== t) {
		t23 = t("chatFilterAllChannels");
		$[33] = t;
		$[34] = t23;
	} else t23 = $[34];
	let t24;
	if ($[35] !== channelFilter || $[36] !== channelTabs || $[37] !== onChannelFilterChange || $[38] !== t23) {
		t24 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.SegmentedTabs, {
			size: "sm",
			items: channelTabs,
			value: channelFilter,
			onChange: onChannelFilterChange,
			label: t23,
			className: "w-fit"
		});
		$[35] = channelFilter;
		$[36] = channelTabs;
		$[37] = onChannelFilterChange;
		$[38] = t23;
		$[39] = t24;
	} else t24 = $[39];
	let t25;
	if ($[40] !== t) {
		t25 = t("chatScopeGroupOnly");
		$[40] = t;
		$[41] = t25;
	} else t25 = $[41];
	let t26;
	if ($[42] !== onScopeFilterChange || $[43] !== scopeFilter || $[44] !== scopeTabs || $[45] !== t25) {
		t26 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.SegmentedTabs, {
			size: "sm",
			items: scopeTabs,
			value: scopeFilter,
			onChange: onScopeFilterChange,
			label: t25,
			className: "w-fit"
		});
		$[42] = onScopeFilterChange;
		$[43] = scopeFilter;
		$[44] = scopeTabs;
		$[45] = t25;
		$[46] = t26;
	} else t26 = $[46];
	let t27;
	if ($[47] !== t24 || $[48] !== t26) {
		t27 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-wrap items-center justify-between gap-2",
			children: [t24, t26]
		});
		$[47] = t24;
		$[48] = t26;
		$[49] = t27;
	} else t27 = $[49];
	let t28;
	if ($[50] !== t) {
		t28 = t("chatSearchRoomsPlaceholder");
		$[50] = t;
		$[51] = t28;
	} else t28 = $[51];
	let t29;
	if ($[52] !== t) {
		t29 = t("chatSearchRoomsPlaceholder");
		$[52] = t;
		$[53] = t29;
	} else t29 = $[53];
	let t30;
	if ($[54] !== onQueryChange) {
		t30 = (event) => onQueryChange(event.target.value);
		$[54] = onQueryChange;
		$[55] = t30;
	} else t30 = $[55];
	let t31;
	if ($[56] !== query || $[57] !== t28 || $[58] !== t29 || $[59] !== t30) {
		t31 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
			type: "search",
			value: query,
			placeholder: t28,
			"aria-label": t29,
			className: "!text-xs",
			onChange: t30
		});
		$[56] = query;
		$[57] = t28;
		$[58] = t29;
		$[59] = t30;
		$[60] = t31;
	} else t31 = $[60];
	let t32;
	if ($[61] !== rooms.length || $[62] !== t) {
		t32 = t("chatRoomCount", { count: rooms.length });
		$[61] = rooms.length;
		$[62] = t;
		$[63] = t32;
	} else t32 = $[63];
	let t33;
	if ($[64] !== t32) {
		t33 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "flex items-center justify-between text-[11px] leading-4 text-(--dsw-alias-label-tertiary)",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "tabular-nums",
				children: t32
			})
		});
		$[64] = t32;
		$[65] = t33;
	} else t33 = $[65];
	let t34;
	if ($[66] !== t27 || $[67] !== t31 || $[68] !== t33) {
		t34 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-col gap-2.5 border-b border-(--dsw-alias-border-l3) p-3",
			children: [
				t27,
				t31,
				t33
			]
		});
		$[66] = t27;
		$[67] = t31;
		$[68] = t33;
		$[69] = t34;
	} else t34 = $[69];
	const t35 = `${baseId}-list`;
	let t36;
	if ($[70] !== error || $[71] !== loading || $[72] !== onOpenChannels || $[73] !== onSelect || $[74] !== rooms || $[75] !== selected?.channelId || $[76] !== selected?.chatId || $[77] !== t) {
		t36 = error ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			className: "m-0 px-3.5 py-5 text-xs leading-5 text-(--dsw-alias-state-error-primary)",
			children: t("chatRoomsLoadFailed", { error })
		}) : loading ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "status",
			className: "m-0 px-3.5 py-5 text-xs leading-5 text-(--dsw-alias-label-secondary)",
			children: t("chatRoomsLoading")
		}) : rooms.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Empty, {
			className: "!min-h-0 !gap-3 !px-4 !py-8",
			title: t("chatRoomsEmpty"),
			description: t("chatRoomsEmptyDescription"),
			icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(UsersRoundIcon, {
				width: 22,
				height: 22
			}),
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
				size: "sm",
				variant: "outline",
				onClick: onOpenChannels,
				children: t("chatOpenChannels")
			})
		}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
			className: "m-0 flex list-none flex-col p-0",
			role: "listbox",
			"aria-label": t("chatTitle"),
			children: rooms.map((room) => {
				const active = selected?.channelId === room.channelId && selected?.chatId === room.chatId;
				const Icon = room.channelId === "feishu" ? FeishuIcon : QQIcon;
				const roomTitle = formatChatRoomTitle(room, t);
				const preview = formatChatRoomPreview(room);
				const phase = phaseMeta(room.live.phase, room.live.bufferedCount, t);
				return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("li", {
					className: "border-b border-(--dsw-alias-border-l3) last:border-b-0",
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
						type: "button",
						role: "option",
						"aria-selected": active,
						onClick: () => onSelect(room),
						className: `flex w-full cursor-pointer flex-col gap-1.5 border-0 border-l-2 px-3.5 py-3 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-(--dsw-alias-state-business-primary) focus-visible:ring-inset ${active ? "border-l-(--dsw-alias-state-business-primary) bg-(--dsw-alias-interactive-bg-hover)" : "border-l-transparent bg-transparent hover:bg-(--dsw-alias-interactive-bg-hover)"}`,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "flex items-center justify-between gap-2",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									className: "inline-flex min-w-0 items-center gap-1.5",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Icon, {
										width: 14,
										height: 14,
										className: "shrink-0"
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										title: roomTitle.title,
										className: "truncate text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)",
										children: roomTitle.text
									})]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "shrink-0 text-[11px] leading-4 text-(--dsw-alias-label-tertiary) tabular-nums",
									children: formatShortTime(room.lastMessageAt)
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "flex flex-wrap items-center gap-1.5",
								children: [
									room.scope === "direct" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
										tone: "quiet",
										children: t("chatRoomScopeDirect")
									}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
										tone: phase.tone,
										children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
											className: "inline-flex items-center gap-1",
											children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.StateDot, {
												state: phase.dot,
												size: phase.dot === "ongoing" ? 10 : 6
											}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: "tabular-nums",
												children: phase.label
											})]
										})
									}),
									!room.listened && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
										tone: "quiet",
										children: t("chatRoomUnlistened")
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "ml-auto text-[11px] leading-4 text-(--dsw-alias-label-tertiary) tabular-nums",
										children: t("chatStatMessagesCount", { count: room.archivedCount })
									})
								]
							}),
							preview && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								title: preview,
								className: "m-0 truncate text-xs leading-4 text-(--dsw-alias-label-secondary)",
								children: preview
							})
						]
					})
				}, `${room.channelId}:${room.chatId}`);
			})
		});
		$[70] = error;
		$[71] = loading;
		$[72] = onOpenChannels;
		$[73] = onSelect;
		$[74] = rooms;
		$[75] = selected?.channelId;
		$[76] = selected?.chatId;
		$[77] = t;
		$[78] = t36;
	} else t36 = $[78];
	let t37;
	if ($[79] !== t35 || $[80] !== t36) {
		t37 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			id: t35,
			className: "flex min-h-0 flex-1 flex-col overflow-y-auto @min-[820px]:max-h-[680px]",
			children: t36
		});
		$[79] = t35;
		$[80] = t36;
		$[81] = t37;
	} else t37 = $[81];
	let t38;
	if ($[82] !== t34 || $[83] !== t37) {
		t38 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("aside", {
			className: "flex min-w-0 flex-col overflow-hidden rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)",
			children: [t34, t37]
		});
		$[82] = t34;
		$[83] = t37;
		$[84] = t38;
	} else t38 = $[84];
	return t38;
}
// src/client/pages/chat/page.tsx
function RoomDetailPane(t0) {
	const $ = (0, react_compiler_runtime.c)(65);
	const { channelId, chatId, onBack } = t0;
	const { t } = useTranslation();
	const client = (0, _tanstack_react_query.useQueryClient)();
	const subTab = useStore(_temp$28);
	const { setChatSubTab, openThread } = useActions();
	const [msgQuery, setMsgQuery] = (0, react.useState)("");
	const [statusFilter, setStatusFilter] = (0, react.useState)("all");
	const [includeDismissed, setIncludeDismissed] = (0, react.useState)(true);
	const [observeFeedback, setObserveFeedback] = (0, react.useState)(null);
	const [observeError, setObserveError] = (0, react.useState)(null);
	let t1;
	if ($[0] !== msgQuery) {
		t1 = msgQuery.trim();
		$[0] = msgQuery;
		$[1] = t1;
	} else t1 = $[1];
	const debouncedMsgQuery = useDebouncedValue(t1);
	let detailQueryParams;
	let t2;
	let t3;
	if ($[2] !== channelId || $[3] !== chatId || $[4] !== debouncedMsgQuery || $[5] !== includeDismissed || $[6] !== statusFilter) {
		detailQueryParams = {
			...debouncedMsgQuery ? { query: debouncedMsgQuery } : {},
			...statusFilter !== "all" ? { status: statusFilter } : {},
			includeDismissed: includeDismissed ? "true" : "false"
		};
		t3 = _tanstack_react_query.useQuery;
		t2 = keys.chatRoomDetail(channelId, chatId, detailQueryParams);
		$[2] = channelId;
		$[3] = chatId;
		$[4] = debouncedMsgQuery;
		$[5] = includeDismissed;
		$[6] = statusFilter;
		$[7] = detailQueryParams;
		$[8] = t2;
		$[9] = t3;
	} else {
		detailQueryParams = $[7];
		t2 = $[8];
		t3 = $[9];
	}
	let t4;
	if ($[10] !== channelId || $[11] !== chatId || $[12] !== detailQueryParams) {
		t4 = () => getApiSupermeshChatRoomChannelIdChatId({
			channelId,
			chatId: encodeURIComponent(chatId)
		}, detailQueryParams);
		$[10] = channelId;
		$[11] = chatId;
		$[12] = detailQueryParams;
		$[13] = t4;
	} else t4 = $[13];
	let t5;
	if ($[14] !== t2 || $[15] !== t4) {
		t5 = {
			queryKey: t2,
			queryFn: t4,
			refetchInterval: 5e3,
			staleTime: 0,
			refetchOnMount: "always",
			placeholderData: _tanstack_react_query.keepPreviousData
		};
		$[14] = t2;
		$[15] = t4;
		$[16] = t5;
	} else t5 = $[16];
	const detail = t3(t5);
	let t6;
	if ($[17] !== channelId || $[18] !== chatId) {
		t6 = () => postApiSupermeshChatRoomChannelIdChatIdObserve({
			channelId,
			chatId: encodeURIComponent(chatId)
		});
		$[17] = channelId;
		$[18] = chatId;
		$[19] = t6;
	} else t6 = $[19];
	let t7;
	if ($[20] !== client) {
		t7 = () => {
			client.invalidateQueries({ queryKey: keys.chat });
			client.invalidateQueries({ queryKey: keys.topic });
		};
		$[20] = client;
		$[21] = t7;
	} else t7 = $[21];
	let t8;
	if ($[22] !== t6 || $[23] !== t7) {
		t8 = {
			mutationFn: t6,
			onSettled: t7
		};
		$[22] = t6;
		$[23] = t7;
		$[24] = t8;
	} else t8 = $[24];
	const observeMutation = (0, _tanstack_react_query.useMutation)(t8);
	let t9;
	if ($[25] !== observeMutation || $[26] !== t) {
		t9 = () => {
			if (observeMutation.isPending) return;
			setObserveFeedback(null);
			setObserveError(null);
			observeMutation.mutate(void 0, {
				onSuccess: (res) => {
					if (res.status === "triggered") setObserveFeedback(t("chatObserveTriggered"));
					else if (res.status === "ignored") setObserveFeedback(t("chatObserveIgnored", { reason: res.reason ?? "" }));
					else if (res.status === "empty_buffer") setObserveFeedback(t("chatObserveEmptyBuffer"));
					else if (res.status === "suppressed") setObserveFeedback(t("chatObserveSuppressed", { reason: suppressionReasonLabel(res.reason, t) || res.reason || "" }));
					else setObserveError(t("chatObserveFailed", { error: res.reason ?? "" }));
				},
				onError: (error) => {
					setObserveError(t("chatObserveFailed", { error: error instanceof Error ? error.message : "" }));
				}
			});
		};
		$[25] = observeMutation;
		$[26] = t;
		$[27] = t9;
	} else t9 = $[27];
	const handleObserveNow = t9;
	if (detail.error) {
		let t10;
		if ($[28] !== detail.error.message || $[29] !== t) {
			t10 = t("chatDetailLoadFailed", { error: detail.error.message });
			$[28] = detail.error.message;
			$[29] = t;
			$[30] = t10;
		} else t10 = $[30];
		let t11;
		if ($[31] !== t10) {
			t11 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-5",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					role: "alert",
					className: "m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)",
					children: t10
				})
			});
			$[31] = t10;
			$[32] = t11;
		} else t11 = $[32];
		return t11;
	}
	if (detail.isLoading || !detail.data) {
		let t10;
		if ($[33] !== t) {
			t10 = t("chatDetailLoading");
			$[33] = t;
			$[34] = t10;
		} else t10 = $[34];
		let t11;
		if ($[35] !== t10) {
			t11 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-5",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					role: "status",
					className: "m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)",
					children: t10
				})
			});
			$[35] = t10;
			$[36] = t11;
		} else t11 = $[36];
		return t11;
	}
	let t10;
	if ($[37] !== detail.data || $[38] !== handleObserveNow || $[39] !== observeError || $[40] !== observeFeedback || $[41] !== observeMutation.isPending || $[42] !== onBack || $[43] !== setChatSubTab || $[44] !== subTab) {
		t10 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(RoomHeader, {
			detail: detail.data,
			subTab,
			observing: observeMutation.isPending,
			observeFeedback,
			observeError,
			onSubTabChange: setChatSubTab,
			onObserveNow: handleObserveNow,
			onBack
		});
		$[37] = detail.data;
		$[38] = handleObserveNow;
		$[39] = observeError;
		$[40] = observeFeedback;
		$[41] = observeMutation.isPending;
		$[42] = onBack;
		$[43] = setChatSubTab;
		$[44] = subTab;
		$[45] = t10;
	} else t10 = $[45];
	let t11;
	if ($[46] !== detail.data || $[47] !== includeDismissed || $[48] !== msgQuery || $[49] !== openThread || $[50] !== statusFilter || $[51] !== subTab) {
		t11 = subTab === "messages" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(MessageStream, {
			detail: detail.data,
			query: msgQuery,
			statusFilter,
			includeDismissed,
			onQueryChange: setMsgQuery,
			onStatusFilterChange: setStatusFilter,
			onIncludeDismissedChange: setIncludeDismissed,
			onOpenThread: openThread
		});
		$[46] = detail.data;
		$[47] = includeDismissed;
		$[48] = msgQuery;
		$[49] = openThread;
		$[50] = statusFilter;
		$[51] = subTab;
		$[52] = t11;
	} else t11 = $[52];
	let t12;
	if ($[53] !== detail.data || $[54] !== openThread || $[55] !== subTab) {
		t12 = subTab === "observer" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ObserverHistory, {
			detail: detail.data,
			onOpenThread: openThread
		});
		$[53] = detail.data;
		$[54] = openThread;
		$[55] = subTab;
		$[56] = t12;
	} else t12 = $[56];
	let t13;
	if ($[57] !== detail.data || $[58] !== subTab) {
		t13 = subTab === "rules" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ObserverRules, { detail: detail.data });
		$[57] = detail.data;
		$[58] = subTab;
		$[59] = t13;
	} else t13 = $[59];
	let t14;
	if ($[60] !== t10 || $[61] !== t11 || $[62] !== t12 || $[63] !== t13) {
		t14 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex min-w-0 flex-col overflow-hidden rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)",
			children: [
				t10,
				t11,
				t12,
				t13
			]
		});
		$[60] = t10;
		$[61] = t11;
		$[62] = t12;
		$[63] = t13;
		$[64] = t14;
	} else t14 = $[64];
	return t14;
}
function _temp$28(state) {
	return state.chat.subTab;
}
function Chat() {
	const $ = (0, react_compiler_runtime.c)(76);
	const { t } = useTranslation();
	const chatState = useStore(_temp2$21);
	const { selectChatRoom, setChatFilters, go } = useActions();
	const [mobileDetailOpen, setMobileDetailOpen] = (0, react.useState)(false);
	let t0;
	if ($[0] !== chatState.query) {
		t0 = chatState.query.trim();
		$[0] = chatState.query;
		$[1] = t0;
	} else t0 = $[1];
	const debouncedQuery = useDebouncedValue(t0);
	let t1;
	let t2;
	let t3;
	if ($[2] !== chatState.channelFilter || $[3] !== chatState.scopeFilter || $[4] !== debouncedQuery) {
		const listQueryParams = {
			...chatState.channelFilter !== "all" ? { channel: chatState.channelFilter } : {},
			scope: chatState.scopeFilter,
			...debouncedQuery ? { query: debouncedQuery } : {}
		};
		t2 = _tanstack_react_query.useQuery;
		t1 = keys.chatRooms(listQueryParams);
		t3 = () => getApiSupermeshChatRoom(listQueryParams);
		$[2] = chatState.channelFilter;
		$[3] = chatState.scopeFilter;
		$[4] = debouncedQuery;
		$[5] = t1;
		$[6] = t2;
		$[7] = t3;
	} else {
		t1 = $[5];
		t2 = $[6];
		t3 = $[7];
	}
	let t4;
	if ($[8] !== t1 || $[9] !== t3) {
		t4 = {
			queryKey: t1,
			queryFn: t3,
			refetchInterval: 5e3,
			placeholderData: _tanstack_react_query.keepPreviousData
		};
		$[8] = t1;
		$[9] = t3;
		$[10] = t4;
	} else t4 = $[10];
	const roomsQuery = t2(t4);
	let t5;
	if ($[11] !== roomsQuery.data?.channels) {
		t5 = roomsQuery.data?.channels ?? [];
		$[11] = roomsQuery.data?.channels;
		$[12] = t5;
	} else t5 = $[12];
	const channels = t5;
	let t6;
	if ($[13] !== roomsQuery.data?.rooms) {
		t6 = roomsQuery.data?.rooms ?? [];
		$[13] = roomsQuery.data?.rooms;
		$[14] = t6;
	} else t6 = $[14];
	const rooms = t6;
	let t7;
	if ($[15] !== chatState.selected || $[16] !== rooms) {
		t7 = (chatState.selected ? rooms.find((item) => item.channelId === chatState.selected.channelId && item.chatId === chatState.selected.chatId) : void 0) ?? rooms[0] ?? null;
		$[15] = chatState.selected;
		$[16] = rooms;
		$[17] = t7;
	} else t7 = $[17];
	const activeRoom = t7;
	let t8;
	if ($[18] !== t) {
		t8 = t("tabChats");
		$[18] = t;
		$[19] = t8;
	} else t8 = $[19];
	let t9;
	if ($[20] !== t) {
		t9 = t("chatTitle");
		$[20] = t;
		$[21] = t9;
	} else t9 = $[21];
	let t10;
	if ($[22] !== t9) {
		t10 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
			className: "m-0 text-base leading-6 font-medium text-(--dsw-alias-label-primary)",
			children: t9
		});
		$[22] = t9;
		$[23] = t10;
	} else t10 = $[23];
	let t11;
	if ($[24] !== t) {
		t11 = t("chatDescription");
		$[24] = t;
		$[25] = t11;
	} else t11 = $[25];
	let t12;
	if ($[26] !== t11) {
		t12 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "m-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-secondary)",
			children: t11
		});
		$[26] = t11;
		$[27] = t12;
	} else t12 = $[27];
	let t13;
	if ($[28] !== t10 || $[29] !== t12) {
		t13 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "min-w-0",
			children: [t10, t12]
		});
		$[28] = t10;
		$[29] = t12;
		$[30] = t13;
	} else t13 = $[30];
	let t14;
	if ($[31] !== channels || $[32] !== t) {
		t14 = channels.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "flex flex-wrap items-center gap-2",
			children: channels.map((ch) => {
				const Icon = ch.channelId === "feishu" ? FeishuIcon : QQIcon;
				const dotState = ch.connectionStatus === "connected" ? "done" : ch.connectionStatus === "connecting" ? "ongoing" : ch.connectionStatus === "error" ? "error" : "idle";
				const budgetText = ch.budget.limit <= 0 ? t("chatBudgetUnlimited", { used: ch.budget.used }) : t("chatBudgetUsage", {
					used: ch.budget.used,
					limit: ch.budget.limit
				});
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "inline-flex items-center gap-2 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-2.5 py-1.5 text-xs",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Icon, {
							width: 14,
							height: 14,
							className: "shrink-0"
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "font-medium text-(--dsw-alias-label-primary)",
							children: ch.name
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.StateDot, {
							state: dotState,
							size: dotState === "ongoing" ? 10 : 6
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "text-[11px] text-(--dsw-alias-label-secondary) tabular-nums",
							children: `${t("chatBudgetLabel")} ${budgetText}`
						})
					]
				}, ch.channelId);
			})
		});
		$[31] = channels;
		$[32] = t;
		$[33] = t14;
	} else t14 = $[33];
	let t15;
	if ($[34] !== t13 || $[35] !== t14) {
		t15 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
			className: "flex flex-wrap items-start justify-between gap-3",
			children: [t13, t14]
		});
		$[34] = t13;
		$[35] = t14;
		$[36] = t15;
	} else t15 = $[36];
	const t16 = mobileDetailOpen && activeRoom ? "hidden @min-[820px]:block" : "block";
	let t17;
	if ($[37] !== activeRoom) {
		t17 = activeRoom ? {
			channelId: activeRoom.channelId,
			chatId: activeRoom.chatId
		} : null;
		$[37] = activeRoom;
		$[38] = t17;
	} else t17 = $[38];
	const t18 = roomsQuery.error ? roomsQuery.error.message : null;
	let t19;
	let t20;
	let t21;
	if ($[39] !== setChatFilters) {
		t19 = (channelFilter) => setChatFilters({ channelFilter });
		t20 = (scopeFilter) => setChatFilters({ scopeFilter });
		t21 = (query) => setChatFilters({ query });
		$[39] = setChatFilters;
		$[40] = t19;
		$[41] = t20;
		$[42] = t21;
	} else {
		t19 = $[40];
		t20 = $[41];
		t21 = $[42];
	}
	let t22;
	if ($[43] !== selectChatRoom) {
		t22 = (room) => {
			selectChatRoom({
				channelId: room.channelId,
				chatId: room.chatId
			});
			setMobileDetailOpen(true);
		};
		$[43] = selectChatRoom;
		$[44] = t22;
	} else t22 = $[44];
	let t23;
	if ($[45] !== go) {
		t23 = () => go("channel");
		$[45] = go;
		$[46] = t23;
	} else t23 = $[46];
	let t24;
	if ($[47] !== chatState.channelFilter || $[48] !== chatState.query || $[49] !== chatState.scopeFilter || $[50] !== rooms || $[51] !== roomsQuery.isLoading || $[52] !== t17 || $[53] !== t18 || $[54] !== t19 || $[55] !== t20 || $[56] !== t21 || $[57] !== t22 || $[58] !== t23) {
		t24 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(RoomList, {
			rooms,
			selected: t17,
			channelFilter: chatState.channelFilter,
			scopeFilter: chatState.scopeFilter,
			query: chatState.query,
			loading: roomsQuery.isLoading,
			error: t18,
			onChannelFilterChange: t19,
			onScopeFilterChange: t20,
			onQueryChange: t21,
			onSelect: t22,
			onOpenChannels: t23
		});
		$[47] = chatState.channelFilter;
		$[48] = chatState.query;
		$[49] = chatState.scopeFilter;
		$[50] = rooms;
		$[51] = roomsQuery.isLoading;
		$[52] = t17;
		$[53] = t18;
		$[54] = t19;
		$[55] = t20;
		$[56] = t21;
		$[57] = t22;
		$[58] = t23;
		$[59] = t24;
	} else t24 = $[59];
	let t25;
	if ($[60] !== t16 || $[61] !== t24) {
		t25 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: t16,
			children: t24
		});
		$[60] = t16;
		$[61] = t24;
		$[62] = t25;
	} else t25 = $[62];
	const t26 = mobileDetailOpen || !activeRoom ? "block" : "hidden @min-[820px]:block";
	let t27;
	if ($[63] !== activeRoom || $[64] !== t) {
		t27 = activeRoom ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(RoomDetailPane, {
			channelId: activeRoom.channelId,
			chatId: activeRoom.chatId,
			onBack: () => setMobileDetailOpen(false)
		}, `${activeRoom.channelId}:${activeRoom.chatId}`) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) py-12",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Empty, {
				className: "!min-h-0 !gap-2.5",
				title: t("chatSelectRoomEmpty"),
				description: t("chatSelectRoomDescription"),
				icon: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(UsersRoundIcon, {
					width: 24,
					height: 24
				})
			})
		});
		$[63] = activeRoom;
		$[64] = t;
		$[65] = t27;
	} else t27 = $[65];
	let t28;
	if ($[66] !== t26 || $[67] !== t27) {
		t28 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: t26,
			children: t27
		});
		$[66] = t26;
		$[67] = t27;
		$[68] = t28;
	} else t28 = $[68];
	let t29;
	if ($[69] !== t25 || $[70] !== t28) {
		t29 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "grid min-w-0 items-start gap-4 @min-[820px]:grid-cols-[300px_minmax(0,1fr)]",
			children: [t25, t28]
		});
		$[69] = t25;
		$[70] = t28;
		$[71] = t29;
	} else t29 = $[71];
	let t30;
	if ($[72] !== t15 || $[73] !== t29 || $[74] !== t8) {
		t30 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
			className: "@container flex min-w-0 flex-col gap-5 pb-10",
			"aria-label": t8,
			children: [t15, t29]
		});
		$[72] = t15;
		$[73] = t29;
		$[74] = t8;
		$[75] = t30;
	} else t30 = $[75];
	return t30;
}
function _temp2$21(state) {
	return state.chat;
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
			queryFn: _temp$27,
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
		t3 = recent.filter(_temp2$20).length;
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
function _temp2$20(trigger_0) {
	return !trigger_0.mentioned;
}
function _temp$27() {
	return getApiSupermeshTrigger();
}
// src/client/pages/overview/components/ask-card.tsx
function AskCard() {
	const $ = (0, react_compiler_runtime.c)(40);
	const { t } = useTranslation();
	const client = (0, _tanstack_react_query.useQueryClient)();
	const { openThread } = useActions();
	let t0;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = {
			queryKey: keys.pending,
			queryFn: _temp$26,
			refetchInterval: 15e3
		};
		$[0] = t0;
	} else t0 = $[0];
	const { data: pending, error: pendingError } = (0, _tanstack_react_query.useQuery)(t0);
	let t1;
	if ($[1] !== client) {
		t1 = {
			mutationFn: _temp2$19,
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
	if ($[3] !== answer || $[4] !== failure || $[5] !== openThread || $[6] !== pending || $[7] !== pendingError || $[8] !== t) {
		t6 = Symbol.for("react.early_return_sentinel");
		bb0: {
			const asks = pending?.filter(_temp3$11) ?? [];
			let t7;
			if ($[14] !== answer || $[15] !== t) {
				t7 = (id, body) => {
					setFailure(null);
					answer.mutateAsync({
						id,
						body
					}).then((result) => {
						if (!result || result.id !== id || !result.answeredBy && !result.answeredAt) throw new Error(t("askSubmitFailed"));
					}).catch((error) => {
						setFailure(error instanceof Error ? error.message : t("askSubmitFailed"));
					});
				};
				$[14] = answer;
				$[15] = t;
				$[16] = t7;
			} else t7 = $[16];
			const submitBody = t7;
			if (!asks.length && !failure && !pendingError) {
				t6 = null;
				break bb0;
			}
			t2 = "flex flex-col rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-5";
			if ($[17] !== t) {
				t3 = t("askPendingTitle");
				$[17] = t;
				$[18] = t3;
			} else t3 = $[18];
			let t8;
			if ($[19] !== t) {
				t8 = t("askPendingTitle");
				$[19] = t;
				$[20] = t8;
			} else t8 = $[20];
			if ($[21] !== t8) {
				t4 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("summary", {
					className: "cursor-pointer text-sm font-medium",
					children: t8
				});
				$[21] = t8;
				$[22] = t4;
			} else t4 = $[22];
			let t9;
			if ($[23] !== answer || $[24] !== openThread || $[25] !== submitBody || $[26] !== t) {
				t9 = (message_0) => {
					const approval = message_0.approval;
					const ChannelIcon = approval?.channelId === "feishu" ? FeishuIcon : approval?.channelId === "qq" ? QQIcon : approval?.channelId === "wechat" ? WeChatIcon : null;
					const channelLabel = approval?.channelId === "feishu" ? t("triggerFeishu") : approval?.channelId === "qq" ? t("triggerQq") : approval?.channelId === "wechat" ? t("triggerWechat") : null;
					return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "mt-3 flex flex-col gap-2.5 border-t border-(--dsw-alias-border-l3) pt-3",
						children: [
							approval && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "flex flex-col gap-1.5 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-3.5 py-2.5",
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: "flex flex-wrap items-center gap-2",
										children: [ChannelIcon && channelLabel && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
											className: "inline-flex items-center gap-1.5 text-xs font-medium text-(--dsw-alias-label-primary)",
											children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChannelIcon, {
												width: 14,
												height: 14
											}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: channelLabel })]
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
											tone: "warning",
											children: t("askApprovalBadge")
										})]
									}),
									approval.title && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: "m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)",
										children: approval.title
									}),
									approval.summary && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: "m-0 whitespace-pre-wrap text-xs leading-5 text-(--dsw-alias-label-secondary)",
										children: approval.summary
									})
								]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: "m-0 whitespace-pre-wrap text-[13px] leading-5 text-(--dsw-alias-label-primary)",
								children: message_0.message
							}),
							approval && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "flex flex-wrap items-center gap-2",
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
										type: "button",
										size: "sm",
										variant: "primary",
										disabled: answer.isPending,
										onClick: () => submitBody(message_0.id, {
											decision: "approve",
											answer: "允许建单"
										}),
										children: t("askApproveButton")
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
										type: "button",
										size: "sm",
										variant: "outline",
										disabled: answer.isPending,
										onClick: () => submitBody(message_0.id, {
											decision: "reject",
											answer: "忽略"
										}),
										children: t("askRejectButton")
									}),
									message_0.threadId && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
										type: "button",
										size: "sm",
										variant: "ghost",
										onClick: () => openThread(message_0.threadId),
										children: t("askOpenTopic")
									})
								]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
								className: "flex flex-wrap items-center gap-2",
								onSubmit: (event) => {
									event.preventDefault();
									const form = event.currentTarget;
									submitBody(message_0.id, { answer: String(new FormData(form).get("answer") ?? "") });
								},
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
										name: "answer",
										required: true,
										"aria-label": t("askInputLabel"),
										disabled: answer.isPending,
										className: "min-w-44 flex-1"
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
										type: "submit",
										size: "sm",
										variant: approval ? "outline" : "primary",
										disabled: answer.isPending,
										children: t("askSubmit")
									}),
									!approval && message_0.threadId && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
										type: "button",
										size: "sm",
										variant: "outline",
										onClick: () => openThread(message_0.threadId),
										children: t("askOpenTopic")
									})
								]
							})
						]
					}, message_0.id);
				};
				$[23] = answer;
				$[24] = openThread;
				$[25] = submitBody;
				$[26] = t;
				$[27] = t9;
			} else t9 = $[27];
			t5 = asks.map(t9);
		}
		$[3] = answer;
		$[4] = failure;
		$[5] = openThread;
		$[6] = pending;
		$[7] = pendingError;
		$[8] = t;
		$[9] = t2;
		$[10] = t3;
		$[11] = t4;
		$[12] = t5;
		$[13] = t6;
	} else {
		t2 = $[9];
		t3 = $[10];
		t4 = $[11];
		t5 = $[12];
		t6 = $[13];
	}
	if (t6 !== Symbol.for("react.early_return_sentinel")) return t6;
	let t7;
	if ($[28] !== pendingError || $[29] !== t) {
		t7 = pendingError && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			className: "m-0 mt-2 text-xs text-(--dsw-alias-state-error-primary)",
			children: pendingError instanceof Error ? pendingError.message : t("askLoadFailed")
		});
		$[28] = pendingError;
		$[29] = t;
		$[30] = t7;
	} else t7 = $[30];
	let t8;
	if ($[31] !== failure) {
		t8 = failure && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			className: "m-0 mt-2 text-xs text-(--dsw-alias-state-error-primary)",
			children: failure
		});
		$[31] = failure;
		$[32] = t8;
	} else t8 = $[32];
	let t9;
	if ($[33] !== t2 || $[34] !== t3 || $[35] !== t4 || $[36] !== t5 || $[37] !== t7 || $[38] !== t8) {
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
		$[33] = t2;
		$[34] = t3;
		$[35] = t4;
		$[36] = t5;
		$[37] = t7;
		$[38] = t8;
		$[39] = t9;
	} else t9 = $[39];
	return t9;
}
function _temp3$11(message) {
	return message.kind === "ask";
}
function _temp2$19(input) {
	return postApiSupermeshAskIdAnswer({ id: encodeURIComponent(input.id) }, input.body);
}
function _temp$26() {
	return getApiSupermeshPending();
}
// src/client/pages/overview/components/blocked-card.tsx
const TARGET_LABELS = {
	main: "graphOrchestrator",
	project: "triggerProjectAgent",
	supervisor: "graphSupervisor",
	user: "triggerUser"
};
function isBlocked(row) {
	return row.status === "stalled" || row.status === "pending" && Boolean(row.deliveryError);
}
/** 同一条触发上多个目标受阻只占一条；按最近失败时间排序，人先看刚坏的。 */
function groupBlocked(rows, threads, fallbackTitle) {
	const groups = /* @__PURE__ */ new Map();
	for (const row of rows) {
		if (!isBlocked(row)) continue;
		const key = row.triggerId ?? row.threadId ?? row.id;
		const current = groups.get(key);
		if (current) current.push(row);
		else groups.set(key, [row]);
	}
	return [...groups.entries()].map(([key, targets]) => {
		const head = targets[0];
		const thread = head.threadId ? threads.get(head.threadId) : void 0;
		return {
			key,
			triggerId: head.triggerId ?? void 0,
			threadId: head.threadId ?? void 0,
			title: thread?.title || fallbackTitle,
			at: head.createdAt,
			targets
		};
	}).sort((left, right) => right.at.localeCompare(left.at));
}
function BlockedCard() {
	const $ = (0, react_compiler_runtime.c)(40);
	const { t } = useTranslation();
	const { openTriggerDelivery } = useActions();
	const [expanded, setExpanded] = (0, react.useState)(null);
	let t0;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = {
			queryKey: keys.delivery,
			queryFn: _temp$25,
			refetchInterval: 15e3
		};
		$[0] = t0;
	} else t0 = $[0];
	const delivery = (0, _tanstack_react_query.useQuery)(t0);
	let t1;
	if ($[1] === Symbol.for("react.memo_cache_sentinel")) {
		t1 = {
			queryKey: keys.thread,
			queryFn: _temp2$18,
			refetchInterval: 3e4
		};
		$[1] = t1;
	} else t1 = $[1];
	const thread = (0, _tanstack_react_query.useQuery)(t1);
	let t2;
	let t3;
	let t4;
	let t5;
	let t6;
	let t7;
	if ($[2] !== delivery.data || $[3] !== delivery.error || $[4] !== expanded || $[5] !== openTriggerDelivery || $[6] !== t || $[7] !== thread.data) {
		t7 = Symbol.for("react.early_return_sentinel");
		bb0: {
			const threads = new Map((thread.data ?? []).map(_temp3$10));
			const groups = groupBlocked(delivery.data ?? [], threads, t("overviewDeliveryFallback"));
			if (delivery.error) {
				let t8;
				if ($[14] !== delivery.error.message || $[15] !== t) {
					t8 = delivery.error.message || t("overviewDeliveryFailed");
					$[14] = delivery.error.message;
					$[15] = t;
					$[16] = t8;
				} else t8 = $[16];
				let t9;
				if ($[17] !== t8) {
					t9 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						role: "alert",
						className: "m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)",
						children: t8
					});
					$[17] = t8;
					$[18] = t9;
				} else t9 = $[18];
				t7 = t9;
				break bb0;
			}
			if (!groups.length) {
				t7 = null;
				break bb0;
			}
			t4 = "rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-5";
			if ($[19] !== t) {
				t5 = t("overviewDeliveryTitle");
				$[19] = t;
				$[20] = t5;
			} else t5 = $[20];
			let t8;
			if ($[21] !== t) {
				t8 = t("overviewDeliveryTitle");
				$[21] = t;
				$[22] = t8;
			} else t8 = $[22];
			let t9;
			if ($[23] !== t8) {
				t9 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
					className: "m-0 text-sm font-medium",
					children: t8
				});
				$[23] = t8;
				$[24] = t9;
			} else t9 = $[24];
			let t10;
			if ($[25] !== t) {
				t10 = t("overviewDeliveryHint");
				$[25] = t;
				$[26] = t10;
			} else t10 = $[26];
			let t11;
			if ($[27] !== t10) {
				t11 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "text-xs text-(--dsw-alias-label-tertiary)",
					children: t10
				});
				$[27] = t10;
				$[28] = t11;
			} else t11 = $[28];
			if ($[29] !== t11 || $[30] !== t9) {
				t6 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
					className: "flex flex-wrap items-center justify-between gap-2",
					children: [t9, t11]
				});
				$[29] = t11;
				$[30] = t9;
				$[31] = t6;
			} else t6 = $[31];
			t2 = "m-0 mt-3 flex list-none flex-col gap-2 p-0";
			t3 = groups.map((group) => {
				const threadRow = group.threadId ? threads.get(group.threadId) : void 0;
				const target = threadRow ? formatDeliveryTarget(threadRow) : void 0;
				const first = group.targets[0];
				const open = Boolean(group.threadId && group.triggerId);
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
					className: "rounded-xl border border-(--dsw-alias-border-l3) px-3.5 py-2.5",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-center justify-between gap-2",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								disabled: !open,
								onClick: () => open && openTriggerDelivery(group.threadId, group.triggerId),
								className: "min-w-0 cursor-pointer truncate border-0 bg-transparent p-0 text-left text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary) disabled:cursor-default",
								title: target ?? group.title,
								children: group.title
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "flex shrink-0 items-center gap-2",
								children: [
									group.targets.length > 1 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
										tone: "danger",
										children: t("overviewDeliveryTargetCount", { count: group.targets.length })
									}),
									group.targets.length > 1 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
										size: "sm",
										variant: "ghost",
										"aria-expanded": expanded === group.key,
										onClick: () => setExpanded((value) => value === group.key ? null : group.key),
										children: t(expanded === group.key ? "triggerCollapseBody" : "triggerExpandBody")
									}),
									open && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
										size: "sm",
										variant: "outline",
										onClick: () => openTriggerDelivery(group.threadId, group.triggerId),
										children: t("overviewDeliveryOpen")
									})
								]
							})]
						}),
						target && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: "m-0 mt-1 break-all text-[11px] leading-4 text-(--dsw-alias-label-tertiary)",
							children: target
						}),
						expanded === group.key ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
							className: "m-0 mt-2 flex list-none flex-col gap-1.5 p-0",
							children: group.targets.map((item) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
								className: "flex flex-wrap items-baseline gap-2 text-[11px] leading-4",
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
										tone: "danger",
										children: t(TARGET_LABELS[item.type])
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "min-w-0 flex-1 break-all text-(--dsw-alias-state-error-primary)",
										children: item.deliveryError ?? t("overviewDeliveryFailed")
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "tabular-nums text-(--dsw-alias-label-tertiary)",
										children: t("triggerAttempts", { count: item.deliveryAttempts })
									})
								]
							}, item.id))
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: "m-0 mt-1 break-all text-[11px] leading-4 text-(--dsw-alias-state-error-primary)",
							children: first.deliveryError ?? t("overviewDeliveryFailed")
						})
					]
				}, group.key);
			});
		}
		$[2] = delivery.data;
		$[3] = delivery.error;
		$[4] = expanded;
		$[5] = openTriggerDelivery;
		$[6] = t;
		$[7] = thread.data;
		$[8] = t2;
		$[9] = t3;
		$[10] = t4;
		$[11] = t5;
		$[12] = t6;
		$[13] = t7;
	} else {
		t2 = $[8];
		t3 = $[9];
		t4 = $[10];
		t5 = $[11];
		t6 = $[12];
		t7 = $[13];
	}
	if (t7 !== Symbol.for("react.early_return_sentinel")) return t7;
	let t8;
	if ($[32] !== t2 || $[33] !== t3) {
		t8 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
			className: t2,
			children: t3
		});
		$[32] = t2;
		$[33] = t3;
		$[34] = t8;
	} else t8 = $[34];
	let t9;
	if ($[35] !== t4 || $[36] !== t5 || $[37] !== t6 || $[38] !== t8) {
		t9 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
			className: t4,
			"aria-label": t5,
			children: [t6, t8]
		});
		$[35] = t4;
		$[36] = t5;
		$[37] = t6;
		$[38] = t8;
		$[39] = t9;
	} else t9 = $[39];
	return t9;
}
function _temp3$10(row) {
	return [row.id, row];
}
function _temp2$18() {
	return getApiSupermeshThread();
}
function _temp$25() {
	return getApiSupermeshDelivery();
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
			gitlab: GitLabIcon,
			qq: QQIcon,
			wechat: WeChatIcon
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
		const items = (channels ?? []).map(_temp2$17).sort(_temp3$9);
		const displayed = items.slice(0, 3);
		T0 = SummaryCard;
		if ($[13] !== t) {
			t2 = t("overviewChannels");
			$[13] = t;
			$[14] = t2;
		} else t2 = $[14];
		t3 = `${items.filter(_temp4$5).length}/${items.length}`;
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
			className: "mt-auto grid min-h-[83px] grid-cols-3 gap-2",
			children: displayed.map(_temp5$4)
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
function _temp5$4(channel_1) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChannelTile, { channel: channel_1 }, channel_1.kind);
}
function _temp4$5(channel_0) {
	return channel_0.connected;
}
function _temp3$9(left, right) {
	return Number(right.connected) - Number(left.connected);
}
function _temp2$17(channel) {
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
					children: segments.map(_temp2$16)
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
function _temp2$16(segment_0) {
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
	const [expanded, setExpanded] = (0, react.useState)(_temp2$15);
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
			queryFn: _temp5$3,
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
function _temp5$3() {
	return getApiSupermeshGroup();
}
function _temp4$4() {
	return getApiSupermeshEdge();
}
function _temp3$8() {
	return getApiSupermeshNode();
}
function _temp2$15() {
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
// src/client/pages/ticket/model.ts
const TRIGGER_KIND_KEYS = {
	comment: "triggerKindComment",
	open: "triggerKindOpen",
	close: "triggerKindClose",
	ci: "triggerKindCi",
	push: "triggerKindPush"
};
const PR_STATE_KEYS = {
	open: "ticketPrOpen",
	merged: "ticketPrMerged",
	closed: "ticketPrClosed"
};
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
function formatTicketTriggerSource(task, t) {
	const prUrl = task.prUrl && /^https?:\/\//i.test(task.prUrl) ? task.prUrl : null;
	const prNumber = prUrl?.match(/\/(?:pull|merge_requests)\/(\d+)(?:[/?#]|$)/)?.[1];
	if (prNumber && prUrl) {
		const stateKey = task.prState ? PR_STATE_KEYS[task.prState] : void 0;
		const stateLabel = stateKey ? t(stateKey) : task.prState;
		return {
			text: stateLabel ? `PR #${prNumber} · ${stateLabel}` : `PR #${prNumber}`,
			title: prUrl,
			href: prUrl
		};
	}
	if (!task.latestTriggerKind) return null;
	const kindKey = TRIGGER_KIND_KEYS[task.latestTriggerKind];
	const kindLabel = kindKey ? t(kindKey) : task.latestTriggerKind;
	const href = task.latestTriggerUrl && /^https?:\/\//i.test(task.latestTriggerUrl) ? task.latestTriggerUrl : void 0;
	const target = parseThreadTarget({
		channelId: task.channelId,
		kind: task.latestThreadKind,
		refId: task.latestThreadRef,
		url: href
	});
	if (target.type === "forge") {
		const shortRef = `${target.repo}${target.symbol}${target.number}`;
		if ((task.latestTriggerKind === "ci" || task.latestTriggerKind === "push") && task.latestTriggerRef) return {
			text: `${shortRef} · ${middleEllipsis(task.latestTriggerRef, {
				head: 8,
				tail: 6
			})} ${kindLabel}`,
			title: `${shortRef} (${task.latestTriggerRef})`,
			...href ? { href } : {}
		};
		return {
			text: `${shortRef} · ${kindLabel}`,
			title: href ?? shortRef,
			...href ? { href } : {}
		};
	}
	if (target.type === "branch_ci") return {
		text: `${middleEllipsis(`${target.repo}:${target.branch}`, 28)} · ${kindLabel}`,
		...task.latestThreadRef ? { title: task.latestThreadRef } : {},
		...href ? { href } : {}
	};
	if (target.type === "chat") {
		const actor = task.latestTriggerActor?.trim();
		const readableActor = actor && !isOpaqueIdentifier(actor) ? actor : null;
		if (task.latestTriggerRef === "passive_batch") {
			const passiveLabel = t("triggerKindPassiveBatch");
			return { text: readableActor ? `${readableActor} · ${passiveLabel}` : passiveLabel };
		}
		return { text: readableActor ? `${readableActor} · ${kindLabel}` : kindLabel };
	}
	if (task.latestTriggerRef) return {
		text: `${middleEllipsis(task.latestTriggerRef, {
			head: 12,
			tail: 6
		})} · ${kindLabel}`,
		title: task.latestTriggerRef,
		...href ? { href } : {}
	};
	return {
		text: kindLabel,
		...href ? { href } : {}
	};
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
	const source = formatTicketTriggerSource(task, t);
	const title = sanitizeChatTitle(task.title, task.title);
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
					}), title]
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
						source && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							"aria-hidden": "true",
							children: "·"
						}), source.href ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("a", {
							href: source.href,
							target: "_blank",
							rel: "noopener noreferrer",
							title: source.title,
							className: "whitespace-nowrap text-(--dsw-alias-state-business-primary) underline-offset-4 hover:underline focus-visible:underline",
							children: source.text
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							title: source.title,
							className: "whitespace-nowrap",
							children: source.text
						})] }),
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
	const $ = (0, react_compiler_runtime.c)(15);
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
	let t6;
	if ($[10] === Symbol.for("react.memo_cache_sentinel")) {
		t4 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(AskCard, {});
		t5 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(BlockedCard, {});
		t6 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TaskViewCard, {});
		$[10] = t4;
		$[11] = t5;
		$[12] = t6;
	} else {
		t4 = $[10];
		t5 = $[11];
		t6 = $[12];
	}
	let t7;
	if ($[13] !== t3) {
		t7 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-col gap-7 pb-10",
			children: [
				t3,
				t4,
				t5,
				t6
			]
		});
		$[13] = t3;
		$[14] = t7;
	} else t7 = $[14];
	return t7;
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
function PresetSelect({ catalog, value, pending, disabled = false, onSelect }) {
	const { t } = useTranslation();
	const [open, setOpen] = (0, react.useState)(false);
	const defaultPreset = catalog.presets.find((preset) => preset.id === catalog.defaultId);
	const defaultName = defaultPreset ? presetCopy(defaultPreset, t).name : catalog.defaultId ?? t("settingWorkerPresetDefaultTag");
	const selectedPreset = value ? catalog.presets.find((preset_0) => preset_0.id === value) : void 0;
	const isDefault = value === null;
	const primaryLabel = isDefault ? defaultName : selectedPreset ? presetCopy(selectedPreset, t).name : value;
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
		selectedId: value ?? "",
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
// src/client/pages/setting/model.ts
function sameRoleModel(left, right) {
	return left === right || left !== null && right !== null && left.provider === right.provider && left.model === right.model && left.reasoningEffort === right.reasoningEffort;
}
function sameAgentSettings(left, right) {
	return left.workerPreset === right.workerPreset && Object.keys(left.models).every((role) => sameRoleModel(left.models[role], right.models[role]));
}
function copyAgentSettings(value) {
	return {
		models: { ...value.models },
		workerPreset: value.workerPreset
	};
}
// src/client/pages/setting/components/agents.tsx
function ObserverIcon(props) {
	const $ = (0, react_compiler_runtime.c)(4);
	let t0;
	let t1;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" });
		t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
			cx: "12",
			cy: "12",
			r: "3"
		});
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
	},
	{
		role: "observer",
		label: "settingAgentsObserver",
		description: "settingAgentsObserverDesc",
		icon: ObserverIcon
	}
];
function Agents({ onNotice }) {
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
	const saveModel = (0, _tanstack_react_query.useMutation)({ mutationFn: (input) => patchApiSupermeshAgentModel(input) });
	const savePreset = (0, _tanstack_react_query.useMutation)({ mutationFn: (preset) => patchApiSupermeshAgentPreset({ preset }) });
	const [draft, setDraft] = (0, react.useState)(null);
	const [failed, setFailed] = (0, react.useState)(null);
	const [presetFailed, setPresetFailed] = (0, react.useState)(false);
	const baseline = models.data && presets.data ? {
		models: models.data,
		workerPreset: presets.data.selected
	} : null;
	(0, react.useEffect)(() => {
		if (!baseline) return;
		setDraft((current) => current === null || sameAgentSettings(current, baseline) ? copyAgentSettings(baseline) : current);
	}, [baseline]);
	const pending = saveModel.isPending || savePreset.isPending;
	const dirty = draft !== null && baseline !== null && !sameAgentSettings(draft, baseline);
	const change = (role, selection) => {
		setDraft((current_0) => current_0 && {
			...current_0,
			models: {
				...current_0.models,
				[role]: selection
			}
		});
		setFailed(null);
	};
	const changePreset = (preset_0) => {
		setDraft((current_1) => current_1 && {
			...current_1,
			workerPreset: preset_0
		});
		setPresetFailed(false);
	};
	const discard = () => {
		if (baseline) setDraft(copyAgentSettings(baseline));
		setFailed(null);
		setPresetFailed(false);
	};
	const save = async () => {
		if (!draft || !baseline) return;
		setFailed(null);
		setPresetFailed(false);
		let currentRole = "main";
		try {
			for (const role_0 of [
				"main",
				"project",
				"supervisor",
				"worker",
				"observer"
			]) {
				currentRole = role_0;
				if (sameRoleModel(draft.models[role_0], baseline.models[role_0])) continue;
				const model = draft.models[role_0];
				if (!model) {
					if (role_0 === "observer") await saveModel.mutateAsync({
						role: "observer",
						provider: "",
						model: ""
					});
					continue;
				}
				await saveModel.mutateAsync({
					role: role_0,
					provider: model.provider,
					model: model.model,
					...model.reasoningEffort ? { reasoningEffort: model.reasoningEffort } : {}
				});
			}
			if (draft.workerPreset !== baseline.workerPreset) await savePreset.mutateAsync(draft.workerPreset);
			await client.invalidateQueries({ queryKey: keys.agentModel });
			await client.invalidateQueries({ queryKey: keys.agentPreset });
			onNotice();
		} catch {
			if (draft.workerPreset !== baseline.workerPreset) setPresetFailed(true);
			setFailed(currentRole);
		}
	};
	const error = models.error?.message ?? catalog.error?.message;
	if ((models.isLoading || catalog.isLoading || presets.isLoading) && !error) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
		role: "status",
		className: "m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)",
		children: t("settingAgentsLoading")
	});
	if (!draft || !baseline || !catalog.data || !presets.data) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
		role: "alert",
		className: "m-0 text-xs text-(--dsw-alias-state-error-primary)",
		children: t("settingAgentsCatalogError", { error: error ?? "" })
	});
	const catalogue = catalog.data;
	const fallback = catalogue.default;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
		className: "overflow-hidden rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)",
		"aria-labelledby": "supermesh-agents",
		onSubmit: (event) => {
			event.preventDefault();
			if (dirty && !pending) save();
		},
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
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
					})
				]
			}),
			ROLES.map(({ role: role_1, label, description, icon: Icon }) => {
				const entry = draft.models[role_1];
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap items-center justify-between gap-3 border-t border-(--dsw-alias-border-l3) px-5 py-4",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "flex min-w-56 flex-1 items-start gap-2.5",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-(--dsw-alias-card-fill) text-(--dsw-alias-label-secondary)",
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Icon, {
								width: 14,
								height: 14
							})
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "min-w-0 flex-1",
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "flex flex-wrap items-center gap-2",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", {
										className: "m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)",
										children: t(label)
									}), role_1 === "observer" && entry === null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
										tone: "quiet",
										children: t("settingAgentsObserverInherited")
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									className: "m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)",
									children: t(description)
								}),
								failed === role_1 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									role: "alert",
									className: "m-0 mt-1 text-xs text-(--dsw-alias-state-error-primary)",
									children: t("settingAgentsFailed")
								}),
								role_1 === "worker" && presetFailed && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									role: "alert",
									className: "m-0 mt-1 text-xs text-(--dsw-alias-state-error-primary)",
									children: t("settingWorkerPresetFailed")
								})
							]
						})]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "flex shrink-0 items-center gap-2",
						children: [
							role_1 === "worker" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PresetSelect, {
								catalog: presets.data,
								value: draft.workerPreset,
								pending,
								onSelect: (preset_1) => {
									changePreset(preset_1);
									return Promise.resolve();
								}
							}),
							role_1 === "observer" && entry !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
								type: "button",
								size: "sm",
								variant: "ghost",
								disabled: pending,
								onClick: () => change("observer", null),
								children: t("settingAgentsObserverReset")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(dsh_unified_model.ModelSelect, {
								variant: "outline",
								catalog: catalogue,
								value: entry,
								pending: null,
								disabled: pending,
								loading: catalog.isFetching,
								error: catalog.error?.message ?? null,
								onReload: () => {
									catalog.refetch();
								},
								onChange: (selection_0) => {
									change(role_1, selection_0);
									return Promise.resolve(true);
								}
							})
						]
					})]
				}, role_1);
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("footer", {
				className: "flex items-center justify-end gap-2 border-t border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-5 py-3",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
					type: "button",
					size: "sm",
					variant: "ghost",
					disabled: pending || !dirty,
					onClick: discard,
					children: t("settingDiscard")
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
					type: "submit",
					size: "sm",
					variant: "primary",
					disabled: pending || !dirty,
					children: t(pending ? "channelSaving" : "settingSave")
				})]
			})
		]
	});
}
// src/client/pages/setting/components/chat-triggers.tsx
function isChatChannel(item) {
	return item.kind === "feishu" || item.kind === "qq";
}
function ChatTriggerSettings() {
	const $ = (0, react_compiler_runtime.c)(79);
	const { t } = useTranslation();
	const id = (0, react.useId)();
	const client = (0, _tanstack_react_query.useQueryClient)();
	const { openChannel } = useActions();
	const [openMenuFor, setOpenMenuFor] = (0, react.useState)(null);
	const [mutationError, setMutationError] = (0, react.useState)(null);
	let t0;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = {
			queryKey: keys.channel,
			queryFn: _temp$18
		};
		$[0] = t0;
	} else t0 = $[0];
	const channels = (0, _tanstack_react_query.useQuery)(t0);
	let t1;
	let t2;
	if ($[1] === Symbol.for("react.memo_cache_sentinel")) {
		t1 = () => {
			setMutationError(null);
		};
		t2 = (error) => {
			setMutationError(error instanceof Error ? error.message : "update_failed");
		};
		$[1] = t1;
		$[2] = t2;
	} else {
		t1 = $[1];
		t2 = $[2];
	}
	let t3;
	if ($[3] !== client) {
		t3 = {
			mutationFn: _temp2$14,
			onSuccess: t1,
			onError: t2,
			onSettled: () => client.invalidateQueries({ queryKey: keys.channel })
		};
		$[3] = client;
		$[4] = t3;
	} else t3 = $[4];
	const updateConfig = (0, _tanstack_react_query.useMutation)(t3);
	let t4;
	let t5;
	let t6;
	let t7;
	let t8;
	let t9;
	if ($[5] !== channels.data || $[6] !== channels.error || $[7] !== channels.isLoading || $[8] !== id || $[9] !== openChannel || $[10] !== openMenuFor || $[11] !== t || $[12] !== updateConfig) {
		const chatChannels = (channels.data ?? []).filter(isChatChannel);
		let t10;
		if ($[19] !== t) {
			t10 = t("channelChatPolicyRequireApproval");
			$[19] = t;
			$[20] = t10;
		} else t10 = $[20];
		let t11;
		if ($[21] !== t10) {
			t11 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "text-[13px] leading-[18px] font-normal text-(--dsw-alias-label-primary)",
				children: t10
			});
			$[21] = t10;
			$[22] = t11;
		} else t11 = $[22];
		let t12;
		if ($[23] !== t) {
			t12 = t("channelChatPolicyRequireApprovalDesc");
			$[23] = t;
			$[24] = t12;
		} else t12 = $[24];
		let t13;
		if ($[25] !== t12) {
			t13 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "text-[11px] leading-4 whitespace-normal text-(--dsw-alias-label-tertiary)",
				children: t12
			});
			$[25] = t12;
			$[26] = t13;
		} else t13 = $[26];
		let t14;
		if ($[27] !== t11 || $[28] !== t13) {
			t14 = {
				id: "require_approval",
				label: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					className: "flex max-w-64 flex-col gap-0.5 py-0.5",
					children: [t11, t13]
				})
			};
			$[27] = t11;
			$[28] = t13;
			$[29] = t14;
		} else t14 = $[29];
		let t15;
		if ($[30] !== t) {
			t15 = t("channelChatPolicyAutoCreate");
			$[30] = t;
			$[31] = t15;
		} else t15 = $[31];
		let t16;
		if ($[32] !== t15) {
			t16 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "text-[13px] leading-[18px] font-normal text-(--dsw-alias-label-primary)",
				children: t15
			});
			$[32] = t15;
			$[33] = t16;
		} else t16 = $[33];
		let t17;
		if ($[34] !== t) {
			t17 = t("channelChatPolicyAutoCreateDesc");
			$[34] = t;
			$[35] = t17;
		} else t17 = $[35];
		let t18;
		if ($[36] !== t17) {
			t18 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "text-[11px] leading-4 whitespace-normal text-(--dsw-alias-label-tertiary)",
				children: t17
			});
			$[36] = t17;
			$[37] = t18;
		} else t18 = $[37];
		let t19;
		if ($[38] !== t16 || $[39] !== t18) {
			t19 = {
				id: "auto_create",
				label: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					className: "flex max-w-64 flex-col gap-0.5 py-0.5",
					children: [t16, t18]
				})
			};
			$[38] = t16;
			$[39] = t18;
			$[40] = t19;
		} else t19 = $[40];
		let t20;
		if ($[41] !== t14 || $[42] !== t19) {
			t20 = [t14, t19];
			$[41] = t14;
			$[42] = t19;
			$[43] = t20;
		} else t20 = $[43];
		const policyItems = t20;
		t4 = "overflow-hidden rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)";
		t5 = `${id}-chat-title`;
		const t21 = `${id}-chat-title`;
		let t22;
		if ($[44] !== t) {
			t22 = t("settingChatTriggersTitle");
			$[44] = t;
			$[45] = t22;
		} else t22 = $[45];
		let t23;
		if ($[46] !== t21 || $[47] !== t22) {
			t23 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
				id: t21,
				className: "m-0 text-sm font-medium text-(--dsw-alias-label-primary)",
				children: t22
			});
			$[46] = t21;
			$[47] = t22;
			$[48] = t23;
		} else t23 = $[48];
		let t24;
		if ($[49] !== t) {
			t24 = t("settingChatTriggersDescription");
			$[49] = t;
			$[50] = t24;
		} else t24 = $[50];
		let t25;
		if ($[51] !== t24) {
			t25 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: "m-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-secondary)",
				children: t24
			});
			$[51] = t24;
			$[52] = t25;
		} else t25 = $[52];
		if ($[53] !== t23 || $[54] !== t25) {
			t6 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
				className: "px-5 py-4",
				children: [t23, t25]
			});
			$[53] = t23;
			$[54] = t25;
			$[55] = t6;
		} else t6 = $[55];
		if ($[56] !== channels.isLoading || $[57] !== t) {
			t7 = channels.isLoading && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				role: "status",
				className: "m-0 border-t border-(--dsw-alias-border-l3) px-5 py-4 text-xs leading-5 text-(--dsw-alias-label-secondary)",
				children: t("channelLoading")
			});
			$[56] = channels.isLoading;
			$[57] = t;
			$[58] = t7;
		} else t7 = $[58];
		if ($[59] !== channels.error || $[60] !== t) {
			t8 = channels.error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				role: "alert",
				className: "m-0 border-t border-(--dsw-alias-border-l3) px-5 py-4 text-xs leading-5 text-(--dsw-alias-state-error-primary)",
				children: t("channelLoadFailed", { error: channels.error.message })
			});
			$[59] = channels.error;
			$[60] = t;
			$[61] = t8;
		} else t8 = $[61];
		let t26;
		if ($[62] !== openChannel || $[63] !== openMenuFor || $[64] !== policyItems || $[65] !== t || $[66] !== updateConfig) {
			t26 = (channel) => {
				const Icon = channel.kind === "feishu" ? FeishuIcon : QQIcon;
				const directEnabled = channel.chatConfig?.directEnabled ?? true;
				const passiveGroupEnabled = channel.chatConfig?.passiveGroupEnabled ?? false;
				const passiveTicketPolicy = channel.chatConfig?.passiveTicketPolicy ?? "require_approval";
				const isSavingThis = updateConfig.isPending && updateConfig.variables?.id === channel.kind;
				const connected = channel.status === "online";
				const statusLabel = !channel.configured ? t("channelNotConfigured") : connected ? t("channelConnected") : channel.status === "disabled" ? t("channelDisabled") : t("overviewDisconnected");
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "flex flex-col gap-3 border-t border-(--dsw-alias-border-l3) px-5 py-4",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center justify-between gap-3",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "flex min-w-0 items-center gap-2.5",
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "flex size-8 shrink-0 items-center justify-center rounded-lg bg-(--dsw-alias-card-fill)",
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Icon, {
										width: 18,
										height: 18
									})
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)",
									children: channel.name
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
									tone: connected ? "success" : "quiet",
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
										className: "inline-flex items-center gap-1.5",
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.StateDot, {
											state: connected ? "done" : "idle",
											size: 6
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: statusLabel })]
									})
								})
							]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(_deepseek_ai_dsh_client_ui_primitives.Button, {
							type: "button",
							size: "sm",
							variant: "outline",
							onClick: () => openChannel(channel.kind),
							"aria-label": `${channel.name} · ${t("settingChatOpenChannel")}`,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("settingChatOpenChannel") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconRightUpOutlineRegular, { size: 13 })]
						})]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "grid gap-2.5 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) p-3.5",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "flex items-center justify-between gap-4",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "min-w-0",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "block text-xs font-medium text-(--dsw-alias-label-primary)",
										children: t("channelChatDirectEnabled")
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "block text-[11px] leading-4 text-(--dsw-alias-label-secondary)",
										children: t("channelChatDirectEnabledHelp")
									})]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Switch, {
									checked: directEnabled,
									disabled: isSavingThis,
									label: `${channel.name} · ${t("channelChatDirectEnabled")}`,
									onChange: (next) => updateConfig.mutate({
										id: channel.kind,
										patch: { directEnabled: next }
									})
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "flex items-center justify-between gap-4 border-t border-(--dsw-alias-border-l3) pt-2.5",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "min-w-0",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "block text-xs font-medium text-(--dsw-alias-label-primary)",
										children: t("channelChatPassiveEnabled")
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "block text-[11px] leading-4 text-(--dsw-alias-label-secondary)",
										children: t("channelChatPassiveEnabledHelp")
									})]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Switch, {
									checked: passiveGroupEnabled,
									disabled: isSavingThis,
									label: `${channel.name} · ${t("channelChatPassiveEnabled")}`,
									onChange: (next_0) => updateConfig.mutate({
										id: channel.kind,
										patch: { passiveGroupEnabled: next_0 }
									})
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "flex flex-wrap items-center justify-between gap-3 border-t border-(--dsw-alias-border-l3) pt-2.5",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "min-w-0 flex-1 basis-48",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "block text-xs font-medium text-(--dsw-alias-label-primary)",
										children: t("channelChatTicketPolicy")
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "block text-[11px] leading-4 text-(--dsw-alias-label-secondary)",
										children: t("channelChatTicketPolicyHelp")
									})]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Menu, {
									open: openMenuFor === channel.kind,
									onClose: () => setOpenMenuFor(null),
									items: policyItems,
									selectedId: passiveTicketPolicy,
									onSelect: (mode) => {
										setOpenMenuFor(null);
										updateConfig.mutate({
											id: channel.kind,
											patch: { passiveTicketPolicy: mode }
										});
									},
									align: "end",
									side: "bottom",
									portal: true,
									anchor: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
										type: "button",
										disabled: isSavingThis,
										"aria-haspopup": "menu",
										"aria-expanded": openMenuFor === channel.kind,
										"aria-label": `${channel.name} · ${t("channelChatTicketPolicy")}`,
										onClick: () => setOpenMenuFor((current) => current === channel.kind ? null : channel.kind),
										className: "inline-flex h-8 min-w-0 cursor-pointer items-center gap-1.5 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) pr-2 pl-2.5 text-xs leading-4 font-normal text-(--dsw-alias-label-primary) outline-none transition-colors hover:bg-(--dsw-alias-interactive-bg-hover) aria-[expanded=true]:bg-(--dsw-alias-interactive-bg-hover) focus-visible:ring-2 focus-visible:ring-(--dsw-alias-state-business-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)",
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: "truncate",
											children: t(passiveTicketPolicy === "auto_create" ? "channelChatPolicyAutoCreate" : "channelChatPolicyRequireApproval")
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconChevronDownOutlineRegular, {
											size: 15,
											className: `flex-none translate-y-[0.5px] text-(--dsw-alias-label-tertiary) transition-transform duration-120 ${openMenuFor === channel.kind ? "rotate-180" : ""}`
										})]
									})
								})]
							})
						]
					})]
				}, channel.kind);
			};
			$[62] = openChannel;
			$[63] = openMenuFor;
			$[64] = policyItems;
			$[65] = t;
			$[66] = updateConfig;
			$[67] = t26;
		} else t26 = $[67];
		t9 = chatChannels.map(t26);
		$[5] = channels.data;
		$[6] = channels.error;
		$[7] = channels.isLoading;
		$[8] = id;
		$[9] = openChannel;
		$[10] = openMenuFor;
		$[11] = t;
		$[12] = updateConfig;
		$[13] = t4;
		$[14] = t5;
		$[15] = t6;
		$[16] = t7;
		$[17] = t8;
		$[18] = t9;
	} else {
		t4 = $[13];
		t5 = $[14];
		t6 = $[15];
		t7 = $[16];
		t8 = $[17];
		t9 = $[18];
	}
	let t10;
	if ($[68] !== mutationError || $[69] !== t) {
		t10 = mutationError && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			className: "m-0 border-t border-(--dsw-alias-border-l3) px-5 py-3 text-xs leading-5 text-(--dsw-alias-state-error-primary)",
			children: t("settingChatUpdateFailed", { error: mutationError })
		});
		$[68] = mutationError;
		$[69] = t;
		$[70] = t10;
	} else t10 = $[70];
	let t11;
	if ($[71] !== t10 || $[72] !== t4 || $[73] !== t5 || $[74] !== t6 || $[75] !== t7 || $[76] !== t8 || $[77] !== t9) {
		t11 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
			className: t4,
			"aria-labelledby": t5,
			children: [
				t6,
				t7,
				t8,
				t9,
				t10
			]
		});
		$[71] = t10;
		$[72] = t4;
		$[73] = t5;
		$[74] = t6;
		$[75] = t7;
		$[76] = t8;
		$[77] = t9;
		$[78] = t11;
	} else t11 = $[78];
	return t11;
}
function _temp2$14(input) {
	return putApiSupermeshChannelIdConfiguration({ id: input.id }, { chatConfig: input.patch });
}
function _temp$18() {
	return getApiSupermeshChannel();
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
	const items = value.map(_temp$17).filter(Boolean);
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
function _temp$17(name) {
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
		names = value.administrators.map(_temp$16).filter(Boolean);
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
function _temp$16(name) {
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
	const $ = (0, react_compiler_runtime.c)(163);
	const { t } = useTranslation();
	const activeSection = useStore(_temp$15);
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
					value: "chat",
					label: "settingChat",
					icon: _deepseek_ai_dsh_client_ui_primitives.IconNewChatOutlineRegular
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
				chat: false,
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
					t29 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Agents, { onNotice: () => setNotice("saved") });
					$[79] = t29;
				} else t29 = $[79];
				content = t29;
			} else if (activeSection === "chat") {
				let t29;
				if ($[80] === Symbol.for("react.memo_cache_sentinel")) {
					t29 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChatTriggerSettings, {});
					$[80] = t29;
				} else t29 = $[80];
				content = t29;
			} else if (setting.error) {
				const t29 = setting.error.message || "设置加载失败";
				let t30;
				if ($[81] !== t29) {
					t30 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						role: "alert",
						className: "m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)",
						children: t29
					});
					$[81] = t29;
					$[82] = t30;
				} else t30 = $[82];
				content = t30;
			} else if (!draft || !baseline) {
				let t29;
				if ($[83] === Symbol.for("react.memo_cache_sentinel")) {
					t29 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						role: "status",
						className: "m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)",
						children: "正在载入设置…"
					});
					$[83] = t29;
				} else t29 = $[83];
				content = t29;
			} else {
				const t29 = failed === "general";
				let t30;
				if ($[84] !== discard) {
					t30 = () => discard("general");
					$[84] = discard;
					$[85] = t30;
				} else t30 = $[85];
				let t31;
				if ($[86] !== save) {
					t31 = (patch_1) => save(patch_1, "general");
					$[86] = save;
					$[87] = t31;
				} else t31 = $[87];
				let t32;
				if ($[88] !== baseline || $[89] !== change || $[90] !== draft || $[91] !== saveSetting.isPending || $[92] !== t29 || $[93] !== t30 || $[94] !== t31) {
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
					$[88] = baseline;
					$[89] = change;
					$[90] = draft;
					$[91] = saveSetting.isPending;
					$[92] = t29;
					$[93] = t30;
					$[94] = t31;
					$[95] = t32;
				} else t32 = $[95];
				const t33 = failed === "execution";
				let t34;
				if ($[96] !== discard) {
					t34 = () => discard("execution");
					$[96] = discard;
					$[97] = t34;
				} else t34 = $[97];
				let t35;
				if ($[98] !== save) {
					t35 = (patch_2) => save(patch_2, "execution");
					$[98] = save;
					$[99] = t35;
				} else t35 = $[99];
				let t36;
				if ($[100] !== baseline || $[101] !== change || $[102] !== draft || $[103] !== saveSetting.isPending || $[104] !== t33 || $[105] !== t34 || $[106] !== t35) {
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
					$[100] = baseline;
					$[101] = change;
					$[102] = draft;
					$[103] = saveSetting.isPending;
					$[104] = t33;
					$[105] = t34;
					$[106] = t35;
					$[107] = t36;
				} else t36 = $[107];
				const t37 = failed === "delivery";
				let t38;
				if ($[108] !== discard) {
					t38 = () => discard("delivery");
					$[108] = discard;
					$[109] = t38;
				} else t38 = $[109];
				let t39;
				if ($[110] !== save) {
					t39 = (patch_3) => save(patch_3, "delivery");
					$[110] = save;
					$[111] = t39;
				} else t39 = $[111];
				let t40;
				if ($[112] !== baseline || $[113] !== change || $[114] !== draft || $[115] !== saveSetting.isPending || $[116] !== t37 || $[117] !== t38 || $[118] !== t39) {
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
					$[112] = baseline;
					$[113] = change;
					$[114] = draft;
					$[115] = saveSetting.isPending;
					$[116] = t37;
					$[117] = t38;
					$[118] = t39;
					$[119] = t40;
				} else t40 = $[119];
				let t41;
				if ($[120] !== activeSection || $[121] !== t32 || $[122] !== t36 || $[123] !== t40) {
					t41 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Switch$8, {
						value: activeSection,
						children: [
							t32,
							t36,
							t40
						]
					});
					$[120] = activeSection;
					$[121] = t32;
					$[122] = t36;
					$[123] = t40;
					$[124] = t41;
				} else t41 = $[124];
				content = t41;
			}
			t22 = "@container flex min-w-0 flex-col gap-5 pb-10";
			if ($[125] !== t) {
				t23 = t("tabSettings");
				$[125] = t;
				$[126] = t23;
			} else t23 = $[126];
			let t29;
			if ($[127] !== t) {
				t29 = t("tabSettings");
				$[127] = t;
				$[128] = t29;
			} else t29 = $[128];
			let t30;
			if ($[129] !== t29) {
				t30 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
					className: "m-0 text-base font-medium text-(--dsw-alias-label-primary)",
					children: t29
				});
				$[129] = t29;
				$[130] = t30;
			} else t30 = $[130];
			let t31;
			if ($[131] !== t) {
				t31 = t("settingDescription");
				$[131] = t;
				$[132] = t31;
			} else t31 = $[132];
			let t32;
			if ($[133] !== t31) {
				t32 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: "m-0 mt-1 text-[13px] leading-5 text-(--dsw-alias-label-secondary)",
					children: t31
				});
				$[133] = t31;
				$[134] = t32;
			} else t32 = $[134];
			if ($[135] !== t30 || $[136] !== t32) {
				t24 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("header", {
					className: "flex flex-wrap items-start justify-between gap-3",
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [t30, t32] })
				});
				$[135] = t30;
				$[136] = t32;
				$[137] = t24;
			} else t24 = $[137];
			t20 = "grid min-w-0 gap-5 @min-[740px]:grid-cols-[172px_minmax(0,1fr)] @min-[940px]:gap-6";
			t28 = "self-start @min-[740px]:sticky @min-[740px]:top-4";
			if ($[138] !== t) {
				t25 = t("settingNavigation");
				$[138] = t;
				$[139] = t25;
			} else t25 = $[139];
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
		if ($[140] !== t25 || $[141] !== t26 || $[142] !== t27) {
			t29 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("nav", {
				"aria-label": t25,
				className: t26,
				children: t27
			});
			$[140] = t25;
			$[141] = t26;
			$[142] = t27;
			$[143] = t29;
		} else t29 = $[143];
		if ($[144] !== t28 || $[145] !== t29) {
			t21 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("aside", {
				className: t28,
				children: t29
			});
			$[144] = t28;
			$[145] = t29;
			$[146] = t21;
		} else t21 = $[146];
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
	if ($[147] !== t14 || $[148] !== t15 || $[149] !== t16 || $[150] !== t17 || $[151] !== t18 || $[152] !== t19) {
		t25 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			id: t14,
			role: t15,
			"aria-labelledby": t16,
			className: t17,
			children: [t18, t19]
		});
		$[147] = t14;
		$[148] = t15;
		$[149] = t16;
		$[150] = t17;
		$[151] = t18;
		$[152] = t19;
		$[153] = t25;
	} else t25 = $[153];
	let t26;
	if ($[154] !== t20 || $[155] !== t21 || $[156] !== t25) {
		t26 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: t20,
			children: [t21, t25]
		});
		$[154] = t20;
		$[155] = t21;
		$[156] = t25;
		$[157] = t26;
	} else t26 = $[157];
	let t27;
	if ($[158] !== t22 || $[159] !== t23 || $[160] !== t24 || $[161] !== t26) {
		t27 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
			className: t22,
			"aria-label": t23,
			children: [t24, t26]
		});
		$[158] = t22;
		$[159] = t23;
		$[160] = t24;
		$[161] = t26;
		$[162] = t27;
	} else t27 = $[162];
	return t27;
}
function _temp3$6(input) {
	return patchApiSupermeshSetting(input);
}
function _temp2$11() {
	return getApiSupermeshSetting();
}
function _temp$15(state) {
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
			const arrivals = [...triggers.map(_temp$14), ...inbox.filter(t3).map(_temp2$10)].sort(_temp3$5);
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
		message: sanitizeChatText(message_0.message),
		at: message_0.createdAt,
		answer: message_0.answer
	};
}
function _temp$14(trigger) {
	return {
		id: `trigger-${trigger.id}`,
		message: sanitizeChatText(trigger.text),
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
						children: sanitizeChatTitle(issue.title, issue.title)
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
			queryFn: _temp$13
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
function _temp$13() {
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
	const { ticketId, returnTo } = useStore(_temp$12);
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
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Issues, { issues: detail.topics.filter(_temp5$2) }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Section, {
							title: t("ticketDependencies"),
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Relations, {
								links: detail.dependencies.filter(_temp6$2),
								ticketId: task.id,
								empty: t("ticketDependenciesEmpty"),
								clear: true
							})
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Section, {
							title: t("ticketRelatedTasks"),
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Relations, {
								links: detail.dependencies.filter(_temp7$2),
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
function _temp7$2(link_0) {
	return link_0.kind === "relates";
}
function _temp6$2(link) {
	return link.kind === "depends";
}
function _temp5$2(topic) {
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
function _temp$12(state) {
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
// src/client/pages/ticket/components/filters.tsx
function Filters$1() {
	const $ = (0, react_compiler_runtime.c)(50);
	const { t } = useTranslation();
	const { filters, openFilter } = useStore(_temp$11);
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
					},
					{
						id: "qq",
						label: t("triggerQq")
					},
					{
						id: "wechat",
						label: t("triggerWechat")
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
function _temp$11(state) {
	return state.ticket;
}
// src/client/pages/ticket/components/summary.tsx
function Summary$1(t0) {
	const $ = (0, react_compiler_runtime.c)(42);
	const { filters } = t0;
	const { t } = useTranslation();
	const { setTicketFilters } = useActions();
	const selected = useStore(_temp$10);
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
function _temp$10(state) {
	return state.ticket.filters.status;
}
function Ticket() {
	const $ = (0, react_compiler_runtime.c)(118);
	const { t } = useTranslation();
	const filters = useStore(_temp$9);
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
function _temp$9(state) {
	return state.ticket.filters;
}
// src/client/pages/trigger/detail/components/answer-box.tsx
function AnswerBox(t0) {
	const $ = (0, react_compiler_runtime.c)(55);
	const { threadId } = t0;
	const { t } = useTranslation();
	const client = (0, _tanstack_react_query.useQueryClient)();
	let t1;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t1 = {
			queryKey: keys.pending,
			queryFn: _temp$8,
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
	if ($[6] !== answer || $[7] !== ask.id || $[8] !== t) {
		t4 = (body) => {
			setFailure(null);
			answer.mutateAsync({
				id: ask.id,
				body
			}).then((result) => {
				if (!result || result.id !== ask.id || !result.answeredBy && !result.answeredAt) throw new Error(t("askSubmitFailed"));
			}).catch((error) => {
				setFailure(error instanceof Error ? error.message : t("askSubmitFailed"));
			});
		};
		$[6] = answer;
		$[7] = ask.id;
		$[8] = t;
		$[9] = t4;
	} else t4 = $[9];
	const submitBody = t4;
	let t5;
	if ($[10] !== t) {
		t5 = t("askAnswerTopicTitle");
		$[10] = t;
		$[11] = t5;
	} else t5 = $[11];
	let t6;
	if ($[12] !== t5) {
		t6 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
			className: "m-0 text-sm font-medium",
			children: t5
		});
		$[12] = t5;
		$[13] = t6;
	} else t6 = $[13];
	let t7;
	if ($[14] !== ask.approval || $[15] !== t) {
		t7 = ask.approval && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
			tone: "warning",
			children: t("askApprovalBadge")
		});
		$[14] = ask.approval;
		$[15] = t;
		$[16] = t7;
	} else t7 = $[16];
	let t8;
	if ($[17] !== t6 || $[18] !== t7) {
		t8 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-wrap items-center justify-between gap-2",
			children: [t6, t7]
		});
		$[17] = t6;
		$[18] = t7;
		$[19] = t8;
	} else t8 = $[19];
	let t9;
	if ($[20] !== ask.approval) {
		t9 = ask.approval && (ask.approval.title || ask.approval.summary) && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "mt-2.5 flex flex-col gap-1 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-3 py-2",
			children: [ask.approval.title && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: "m-0 text-xs font-medium text-(--dsw-alias-label-primary)",
				children: ask.approval.title
			}), ask.approval.summary && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: "m-0 whitespace-pre-wrap text-xs leading-5 text-(--dsw-alias-label-secondary)",
				children: ask.approval.summary
			})]
		});
		$[20] = ask.approval;
		$[21] = t9;
	} else t9 = $[21];
	let t10;
	if ($[22] !== ask.message) {
		t10 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "m-0 mt-2 whitespace-pre-wrap text-xs leading-5 text-(--dsw-alias-label-secondary)",
			children: ask.message
		});
		$[22] = ask.message;
		$[23] = t10;
	} else t10 = $[23];
	let t11;
	if ($[24] !== answer.isPending || $[25] !== ask.approval || $[26] !== submitBody || $[27] !== t) {
		t11 = ask.approval && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "mt-3 flex flex-wrap items-center gap-2",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
				type: "button",
				size: "sm",
				variant: "primary",
				disabled: answer.isPending,
				onClick: () => submitBody({
					decision: "approve",
					answer: "允许建单"
				}),
				children: t("askApproveButton")
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
				type: "button",
				size: "sm",
				variant: "outline",
				disabled: answer.isPending,
				onClick: () => submitBody({
					decision: "reject",
					answer: "忽略"
				}),
				children: t("askRejectButton")
			})]
		});
		$[24] = answer.isPending;
		$[25] = ask.approval;
		$[26] = submitBody;
		$[27] = t;
		$[28] = t11;
	} else t11 = $[28];
	let t12;
	if ($[29] !== submitBody) {
		t12 = (event) => {
			event.preventDefault();
			const form = event.currentTarget;
			submitBody({ answer: String(new FormData(form).get("answer") ?? "") });
		};
		$[29] = submitBody;
		$[30] = t12;
	} else t12 = $[30];
	let t13;
	if ($[31] !== t) {
		t13 = t("askInputLabel");
		$[31] = t;
		$[32] = t13;
	} else t13 = $[32];
	let t14;
	if ($[33] !== answer.isPending || $[34] !== t13) {
		t14 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
			name: "answer",
			required: true,
			"aria-label": t13,
			disabled: answer.isPending
		});
		$[33] = answer.isPending;
		$[34] = t13;
		$[35] = t14;
	} else t14 = $[35];
	const t15 = ask.approval ? "outline" : "primary";
	const t16 = answer.isPending;
	let t17;
	if ($[36] !== t) {
		t17 = t("askSubmit");
		$[36] = t;
		$[37] = t17;
	} else t17 = $[37];
	let t18;
	if ($[38] !== answer.isPending || $[39] !== t15 || $[40] !== t17) {
		t18 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
			type: "submit",
			size: "sm",
			variant: t15,
			disabled: t16,
			children: t17
		});
		$[38] = answer.isPending;
		$[39] = t15;
		$[40] = t17;
		$[41] = t18;
	} else t18 = $[41];
	let t19;
	if ($[42] !== t12 || $[43] !== t14 || $[44] !== t18) {
		t19 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
			className: "mt-3 flex flex-col gap-2",
			onSubmit: t12,
			children: [t14, t18]
		});
		$[42] = t12;
		$[43] = t14;
		$[44] = t18;
		$[45] = t19;
	} else t19 = $[45];
	let t20;
	if ($[46] !== failure) {
		t20 = failure && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			className: "m-0 mt-2 text-xs text-(--dsw-alias-state-error-primary)",
			children: failure
		});
		$[46] = failure;
		$[47] = t20;
	} else t20 = $[47];
	let t21;
	if ($[48] !== t10 || $[49] !== t11 || $[50] !== t19 || $[51] !== t20 || $[52] !== t8 || $[53] !== t9) {
		t21 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
			className: "rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-4",
			children: [
				t8,
				t9,
				t10,
				t11,
				t19,
				t20
			]
		});
		$[48] = t10;
		$[49] = t11;
		$[50] = t19;
		$[51] = t20;
		$[52] = t8;
		$[53] = t9;
		$[54] = t21;
	} else t21 = $[54];
	return t21;
}
function _temp2$5(input) {
	return postApiSupermeshAskIdAnswer({ id: encodeURIComponent(input.id) }, input.body);
}
function _temp$8() {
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
	if (channel === "feishu" || channel === "qq" || channel === "wechat" || !url || !URL.canParse(url)) return void 0;
	const parsed = new URL(url);
	return ["http:", "https:"].includes(parsed.protocol) && !parsed.username && !parsed.password ? parsed.href : void 0;
}
function formatTriggerThreadLabel(thread, channel, t) {
	const target = parseThreadTarget({
		channelId: channel,
		kind: thread.kind,
		refId: thread.ref,
		threadId: thread.id,
		url: thread.url
	});
	if (target.type === "forge") return {
		text: `${target.repo}${target.symbol}${target.number}`,
		title: thread.url ?? thread.id
	};
	if (target.type === "branch_ci") return {
		text: middleEllipsis(`${target.repo}:${target.branch}`, 32),
		title: thread.id
	};
	if (target.type === "chat") return {
		text: `${channel === "feishu" ? t("triggerFeishu") : channel === "qq" ? t("triggerQq") : t("triggerWechat")} ${target.scope === "direct" ? t("chatRoomScopeDirect") : t("chatRoomScopeGroup")} · ${middleEllipsis(target.chatId, {
			head: 8,
			tail: 7
		})}`,
		title: thread.id
	};
	return {
		text: middleEllipsis(target.value || thread.id, 28),
		title: thread.id
	};
}
function formatTriggerEventRef(ref, t) {
	if (ref === "passive_batch") return {
		text: t("triggerKindPassiveBatch"),
		title: ref,
		isEllipsized: false
	};
	const text = middleEllipsis(ref, {
		head: 12,
		tail: 6
	});
	return {
		text,
		title: ref,
		isEllipsized: text !== ref
	};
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
function Event$1({ event, focused = false }) {
	const ctx = useDshContext();
	const { t } = useTranslation();
	const [expanded, setExpanded] = (0, react.useState)(false);
	const bodyId = (0, react.useId)();
	const ref = (0, react.useRef)(null);
	(0, react.useEffect)(() => {
		if (focused) ref.current?.scrollIntoView({ block: "center" });
	}, [focused]);
	const common = ctx.locale.bind("common");
	const copyLabel = common("copy");
	const copiedLabel = common("copied");
	const footnotes = common("markdown.footnotes");
	const labels = (0, react.useMemo)(() => ({
		code: {
			copyLabel,
			copiedLabel
		},
		footnotes
	}), [
		copyLabel,
		copiedLabel,
		footnotes
	]);
	const href = sourceHref(event.channel, event.url);
	const actorLabel = formatActorDisplay(event.actor);
	const bodyText = event.text ? sanitizeChatText(event.text) : "";
	const refDisplay = event.ref ? formatTriggerEventRef(event.ref, t) : null;
	const targets = {
		main: "graphOrchestrator",
		project: "triggerProjectAgent",
		supervisor: "graphSupervisor",
		worker: "triggerWorkerAgent",
		user: "triggerUser"
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("li", {
		ref,
		className: "relative min-w-0 border-l border-(--dsw-alias-border-l3) pb-6 pl-5 last:pb-0",
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("article", {
			className: "min-w-0 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-4",
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
					className: "flex flex-wrap items-center justify-between gap-2 text-xs",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "relative flex flex-wrap items-center gap-2",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "absolute top-1/2 -left-[11px] size-1.5 -translate-y-1/2 rounded-full bg-(--dsw-alias-state-business-primary)",
								"aria-hidden": "true"
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								title: event.actor || void 0,
								className: "whitespace-nowrap font-medium",
								children: actorLabel
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
								tone: "neutral",
								children: t(KINDS[event.kind])
							}),
							event.mentioned && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
								tone: "info",
								children: t("triggerMentioned")
							}),
							!event.human && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "text-(--dsw-alias-label-tertiary)",
								children: t("triggerAutomated")
							})
						]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center gap-3",
						children: [
							bodyText && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
								size: "sm",
								variant: "ghost",
								"aria-expanded": expanded,
								"aria-controls": bodyId,
								onClick: () => setExpanded((value) => !value),
								children: t(expanded ? "triggerCollapseBody" : "triggerExpandBody")
							}),
							href && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("a", {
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
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("time", {
								dateTime: event.at,
								title: event.at,
								className: "text-[11px] text-(--dsw-alias-label-tertiary) tabular-nums",
								children: [
									event.at.slice(0, 10),
									" ",
									"·",
									" ",
									event.at.slice(11, 16)
								]
							})
						]
					})]
				}),
				bodyText && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					id: bodyId,
					hidden: !expanded,
					className: "my-3 min-w-0 text-[13px] leading-6 text-(--dsw-alias-label-primary) [overflow-wrap:anywhere]",
					children: expanded && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.MarkdownText, {
						text: bodyText,
						labels
					})
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "mt-3 flex flex-wrap items-center gap-2 border-t border-(--dsw-alias-border-l3) pt-3 text-xs text-(--dsw-alias-label-secondary)",
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("triggerDelivery") })
				}),
				event.deliveries.length ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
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
				}),
				refDisplay && event.ref && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
					className: "mb-0 mt-3 flex flex-wrap items-center gap-1.5 text-[11px] text-(--dsw-alias-label-secondary)",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: `${t("triggerRef")}:` }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CompactId, {
						value: event.ref,
						label: refDisplay.text,
						mono: event.ref !== "passive_batch",
						copyable: refDisplay.isEllipsized
					})]
				})
			]
		})
	});
}
// src/client/pages/trigger/detail/page.tsx
function TriggerDetail() {
	const $ = (0, react_compiler_runtime.c)(168);
	const { t } = useTranslation();
	const { go, openTicket } = useActions();
	const id = useStore(_temp$7);
	const focusTriggerId = useStore(_temp2$4);
	let t0;
	if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
		t0 = {
			queryKey: keys.project,
			queryFn: _temp3$2
		};
		$[0] = t0;
	} else t0 = $[0];
	const project = (0, _tanstack_react_query.useQuery)(t0);
	let t1;
	if ($[1] === Symbol.for("react.memo_cache_sentinel")) {
		t1 = {
			queryKey: keys.trigger,
			queryFn: _temp4$1,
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
			queryFn: _temp5$1,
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
			queryFn: _temp6$1,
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
			queryFn: _temp7$1,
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
	let threadLabel;
	let tickets;
	if ($[5] !== delivery.data || $[6] !== error || $[7] !== focusTriggerId || $[8] !== go || $[9] !== id || $[10] !== loading || $[11] !== project.data || $[12] !== subscription.data || $[13] !== t || $[14] !== thread.data || $[15] !== trigger.data) {
		t14 = Symbol.for("react.early_return_sentinel");
		bb0: {
			let t15;
			if ($[30] !== id) {
				t15 = (topic) => topic.latest.thread.id === id;
				$[30] = id;
				$[31] = t15;
			} else t15 = $[31];
			const topic_0 = groupTopics(recordsOf({
				project: project.data,
				trigger: trigger.data,
				thread: thread.data,
				subscription: subscription.data,
				delivery: delivery.data
			})).find(t15);
			let t16;
			if ($[32] === Symbol.for("react.memo_cache_sentinel")) {
				t16 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ArrowLeftIcon, {
					width: 16,
					height: 16
				});
				$[32] = t16;
			} else t16 = $[32];
			let t17;
			if ($[33] !== go) {
				t17 = () => go("trigger");
				$[33] = go;
				$[34] = t17;
			} else t17 = $[34];
			let t18;
			if ($[35] !== t) {
				t18 = t("triggerBack");
				$[35] = t;
				$[36] = t18;
			} else t18 = $[36];
			let t19;
			if ($[37] !== t17 || $[38] !== t18) {
				t19 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
					size: "sm",
					variant: "ghost",
					icon: t16,
					onClick: t17,
					children: t18
				});
				$[37] = t17;
				$[38] = t18;
				$[39] = t19;
			} else t19 = $[39];
			const back = t19;
			if (error) {
				let t20;
				if ($[40] !== back) {
					t20 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: back });
					$[40] = back;
					$[41] = t20;
				} else t20 = $[41];
				const t21 = error.message || "话题详情加载失败，请重试。";
				let t22;
				if ($[42] !== t21) {
					t22 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						role: "alert",
						className: "m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)",
						children: t21
					});
					$[42] = t21;
					$[43] = t22;
				} else t22 = $[43];
				let t23;
				if ($[44] !== t20 || $[45] !== t22) {
					t23 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
						className: "flex flex-col gap-5 pb-10",
						children: [t20, t22]
					});
					$[44] = t20;
					$[45] = t22;
					$[46] = t23;
				} else t23 = $[46];
				t14 = t23;
				break bb0;
			}
			if (loading) {
				let t20;
				if ($[47] !== back) {
					t20 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: back });
					$[47] = back;
					$[48] = t20;
				} else t20 = $[48];
				let t21;
				if ($[49] === Symbol.for("react.memo_cache_sentinel")) {
					t21 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						role: "status",
						className: "m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)",
						children: "正在载入话题详情…"
					});
					$[49] = t21;
				} else t21 = $[49];
				let t22;
				if ($[50] !== t20) {
					t22 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
						className: "flex flex-col gap-5 pb-10",
						children: [t20, t21]
					});
					$[50] = t20;
					$[51] = t22;
				} else t22 = $[51];
				t14 = t22;
				break bb0;
			}
			if (!topic_0) {
				let t20;
				if ($[52] !== back) {
					t20 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: back });
					$[52] = back;
					$[53] = t20;
				} else t20 = $[53];
				let t21;
				if ($[54] !== t) {
					t21 = t("triggerTopicNotFound");
					$[54] = t;
					$[55] = t21;
				} else t21 = $[55];
				let t22;
				if ($[56] !== t21) {
					t22 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Empty, {
						compact: true,
						className: "rounded-xl border border-(--dsw-alias-border-l3) p-5 [&>p]:text-sm [&>p]:text-(--dsw-alias-label-primary)",
						title: t21
					});
					$[56] = t21;
					$[57] = t22;
				} else t22 = $[57];
				let t23;
				if ($[58] !== t20 || $[59] !== t22) {
					t23 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
						className: "flex flex-col gap-5 pb-10",
						children: [t20, t22]
					});
					$[58] = t20;
					$[59] = t22;
					$[60] = t23;
				} else t23 = $[60];
				t14 = t23;
				break bb0;
			}
			const { latest: t20, events } = topic_0;
			latest = t20;
			href = sourceHref(latest.channel, latest.thread.url);
			const channel = latest.channel === "feishu" ? t("triggerFeishu") : latest.channel === "qq" ? t("triggerQq") : latest.channel === "wechat" ? t("triggerWechat") : latest.channel === "github" ? "GitHub" : "GitLab";
			threadLabel = formatTriggerThreadLabel(latest.thread, latest.channel, t);
			const threadTitle = sanitizeChatTitle(latest.thread.title, threadLabel.text);
			tickets = [...new Set(events.flatMap(_temp8$1))];
			t10 = "@container flex min-w-0 flex-col gap-5 pb-10";
			if ($[61] !== t) {
				t11 = t("triggerTopicDetail");
				$[61] = t;
				$[62] = t11;
			} else t11 = $[62];
			if ($[63] !== back) {
				t12 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: back });
				$[63] = back;
				$[64] = t12;
			} else t12 = $[64];
			let t21;
			if ($[65] !== channel) {
				t21 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: channel });
				$[65] = channel;
				$[66] = t21;
			} else t21 = $[66];
			const t22 = href ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("a", {
				href,
				target: "_blank",
				rel: "noopener noreferrer",
				title: t("triggerSampleLink"),
				className: "whitespace-nowrap text-(--dsw-alias-state-business-primary) underline-offset-4 hover:underline focus-visible:underline",
				children: [
					threadLabel.text,
					" ",
					"↗"
				]
			}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				title: threadLabel.title,
				className: "whitespace-nowrap",
				children: threadLabel.text
			});
			const t23 = THREAD_KINDS[latest.thread.kind];
			let t24;
			if ($[67] !== t || $[68] !== t23) {
				t24 = t(t23);
				$[67] = t;
				$[68] = t23;
				$[69] = t24;
			} else t24 = $[69];
			let t25;
			if ($[70] !== t24) {
				t25 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
					tone: "neutral",
					children: t24
				});
				$[70] = t24;
				$[71] = t25;
			} else t25 = $[71];
			const t26 = TRIAGE[latest.thread.triage];
			let t27;
			if ($[72] !== t || $[73] !== t26) {
				t27 = t(t26);
				$[72] = t;
				$[73] = t26;
				$[74] = t27;
			} else t27 = $[74];
			let t28;
			if ($[75] !== t27) {
				t28 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
					tone: "outline",
					children: t27
				});
				$[75] = t27;
				$[76] = t28;
			} else t28 = $[76];
			let t29;
			if ($[77] !== t21 || $[78] !== t22 || $[79] !== t25 || $[80] !== t28) {
				t29 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "mb-2 flex flex-wrap items-center gap-2 text-xs text-(--dsw-alias-label-tertiary)",
					children: [
						t21,
						t22,
						t25,
						t28
					]
				});
				$[77] = t21;
				$[78] = t22;
				$[79] = t25;
				$[80] = t28;
				$[81] = t29;
			} else t29 = $[81];
			t13 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", { children: [t29, /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
				className: "m-0 text-lg leading-7 font-medium [overflow-wrap:anywhere]",
				children: threadTitle
			})] });
			t9 = "grid min-w-0 gap-5 @min-[780px]:grid-cols-[minmax(0,1fr)_250px]";
			t7 = "min-w-0";
			let t30;
			if ($[82] !== t) {
				t30 = t("triggerTimeline");
				$[82] = t;
				$[83] = t30;
			} else t30 = $[83];
			let t31;
			if ($[84] !== t30) {
				t31 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
					className: "m-0 text-sm font-medium",
					children: t30
				});
				$[84] = t30;
				$[85] = t31;
			} else t31 = $[85];
			const t32 = t("triggerEventCount", { count: events.length });
			let t33;
			if ($[86] !== t) {
				t33 = t("triggerNewestFirst");
				$[86] = t;
				$[87] = t33;
			} else t33 = $[87];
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
			let t34;
			if ($[88] !== focusTriggerId) {
				t34 = (event_0) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Event$1, {
					event: event_0,
					focused: event_0.id === focusTriggerId
				}, event_0.id);
				$[88] = focusTriggerId;
				$[89] = t34;
			} else t34 = $[89];
			t6 = events.map(t34);
		}
		$[5] = delivery.data;
		$[6] = error;
		$[7] = focusTriggerId;
		$[8] = go;
		$[9] = id;
		$[10] = loading;
		$[11] = project.data;
		$[12] = subscription.data;
		$[13] = t;
		$[14] = thread.data;
		$[15] = trigger.data;
		$[16] = href;
		$[17] = latest;
		$[18] = t10;
		$[19] = t11;
		$[20] = t12;
		$[21] = t13;
		$[22] = t14;
		$[23] = t5;
		$[24] = t6;
		$[25] = t7;
		$[26] = t8;
		$[27] = t9;
		$[28] = threadLabel;
		$[29] = tickets;
	} else {
		href = $[16];
		latest = $[17];
		t10 = $[18];
		t11 = $[19];
		t12 = $[20];
		t13 = $[21];
		t14 = $[22];
		t5 = $[23];
		t6 = $[24];
		t7 = $[25];
		t8 = $[26];
		t9 = $[27];
		threadLabel = $[28];
		tickets = $[29];
	}
	if (t14 !== Symbol.for("react.early_return_sentinel")) return t14;
	let t15;
	if ($[90] !== t5 || $[91] !== t6) {
		t15 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ol", {
			className: t5,
			children: t6
		});
		$[90] = t5;
		$[91] = t6;
		$[92] = t15;
	} else t15 = $[92];
	let t16;
	if ($[93] !== t15 || $[94] !== t7 || $[95] !== t8) {
		t16 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: t7,
			children: [t8, t15]
		});
		$[93] = t15;
		$[94] = t7;
		$[95] = t8;
		$[96] = t16;
	} else t16 = $[96];
	let t17;
	if ($[97] !== t) {
		t17 = t("triggerThread");
		$[97] = t;
		$[98] = t17;
	} else t17 = $[98];
	let t18;
	if ($[99] !== t17) {
		t18 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
			className: "m-0 text-sm font-medium",
			children: t17
		});
		$[99] = t17;
		$[100] = t18;
	} else t18 = $[100];
	let t19;
	if ($[101] !== t) {
		t19 = t("ticketProject");
		$[101] = t;
		$[102] = t19;
	} else t19 = $[102];
	let t20;
	if ($[103] !== t19) {
		t20 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("dt", {
			className: "text-(--dsw-alias-label-tertiary)",
			children: t19
		});
		$[103] = t19;
		$[104] = t20;
	} else t20 = $[104];
	let t21;
	if ($[105] !== latest.thread.project || $[106] !== t) {
		t21 = latest.thread.project ?? t("triggerNoProject");
		$[105] = latest.thread.project;
		$[106] = t;
		$[107] = t21;
	} else t21 = $[107];
	let t22;
	if ($[108] !== t21) {
		t22 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("dd", {
			className: "m-0 mt-1 break-all leading-5",
			children: t21
		});
		$[108] = t21;
		$[109] = t22;
	} else t22 = $[109];
	let t23;
	if ($[110] !== t20 || $[111] !== t22) {
		t23 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [t20, t22] });
		$[110] = t20;
		$[111] = t22;
		$[112] = t23;
	} else t23 = $[112];
	let t24;
	if ($[113] !== t) {
		t24 = t("triggerThreadSource");
		$[113] = t;
		$[114] = t24;
	} else t24 = $[114];
	let t25;
	if ($[115] !== t24) {
		t25 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("dt", {
			className: "text-(--dsw-alias-label-tertiary)",
			children: t24
		});
		$[115] = t24;
		$[116] = t25;
	} else t25 = $[116];
	let t26;
	if ($[117] !== href || $[118] !== latest.thread.id || $[119] !== threadLabel.text) {
		t26 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("dd", {
			className: "m-0 mt-1 text-xs leading-5",
			children: href ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("a", {
				href,
				target: "_blank",
				rel: "noopener noreferrer",
				title: latest.thread.id,
				className: "inline-block max-w-full truncate whitespace-nowrap text-(--dsw-alias-state-business-primary) underline-offset-4 hover:underline focus-visible:underline",
				children: threadLabel.text
			}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CompactId, {
				value: latest.thread.id,
				label: threadLabel.text,
				mono: false,
				copyable: true
			})
		});
		$[117] = href;
		$[118] = latest.thread.id;
		$[119] = threadLabel.text;
		$[120] = t26;
	} else t26 = $[120];
	let t27;
	if ($[121] !== t25 || $[122] !== t26) {
		t27 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [t25, t26] });
		$[121] = t25;
		$[122] = t26;
		$[123] = t27;
	} else t27 = $[123];
	let t28;
	if ($[124] !== t23 || $[125] !== t27) {
		t28 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("dl", {
			className: "m-0 mt-3 flex flex-col gap-3 text-xs",
			children: [t23, t27]
		});
		$[124] = t23;
		$[125] = t27;
		$[126] = t28;
	} else t28 = $[126];
	let t29;
	if ($[127] !== t18 || $[128] !== t28) {
		t29 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
			className: "rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-4",
			children: [t18, t28]
		});
		$[127] = t18;
		$[128] = t28;
		$[129] = t29;
	} else t29 = $[129];
	let t30;
	if ($[130] !== t) {
		t30 = t("triggerLinkedTasks");
		$[130] = t;
		$[131] = t30;
	} else t30 = $[131];
	let t31;
	if ($[132] !== t30) {
		t31 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
			className: "m-0 text-sm font-medium",
			children: t30
		});
		$[132] = t30;
		$[133] = t31;
	} else t31 = $[133];
	let t32;
	if ($[134] !== openTicket || $[135] !== t || $[136] !== tickets) {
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
		$[134] = openTicket;
		$[135] = t;
		$[136] = tickets;
		$[137] = t32;
	} else t32 = $[137];
	let t33;
	if ($[138] !== t32) {
		t33 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "mt-3 flex flex-wrap gap-2",
			children: t32
		});
		$[138] = t32;
		$[139] = t33;
	} else t33 = $[139];
	let t34;
	if ($[140] !== t31 || $[141] !== t33) {
		t34 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
			className: "rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-4",
			children: [t31, t33]
		});
		$[140] = t31;
		$[141] = t33;
		$[142] = t34;
	} else t34 = $[142];
	let t35;
	if ($[143] !== latest.thread.id) {
		t35 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(AnswerBox, { threadId: latest.thread.id });
		$[143] = latest.thread.id;
		$[144] = t35;
	} else t35 = $[144];
	let t36;
	if ($[145] !== t) {
		t36 = t("triggerExternalText");
		$[145] = t;
		$[146] = t36;
	} else t36 = $[146];
	let t37;
	if ($[147] !== t36) {
		t37 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "m-0 text-[11px] leading-5 text-(--dsw-alias-label-tertiary)",
			children: t36
		});
		$[147] = t36;
		$[148] = t37;
	} else t37 = $[148];
	let t38;
	if ($[149] !== href || $[150] !== t) {
		t38 = href && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "m-0 text-[11px] leading-5 text-(--dsw-alias-label-tertiary)",
			children: t("triggerSampleLink")
		});
		$[149] = href;
		$[150] = t;
		$[151] = t38;
	} else t38 = $[151];
	let t39;
	if ($[152] !== t29 || $[153] !== t34 || $[154] !== t35 || $[155] !== t37 || $[156] !== t38) {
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
		$[152] = t29;
		$[153] = t34;
		$[154] = t35;
		$[155] = t37;
		$[156] = t38;
		$[157] = t39;
	} else t39 = $[157];
	let t40;
	if ($[158] !== t16 || $[159] !== t39 || $[160] !== t9) {
		t40 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: t9,
			children: [t16, t39]
		});
		$[158] = t16;
		$[159] = t39;
		$[160] = t9;
		$[161] = t40;
	} else t40 = $[161];
	let t41;
	if ($[162] !== t10 || $[163] !== t11 || $[164] !== t12 || $[165] !== t13 || $[166] !== t40) {
		t41 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
			className: t10,
			"aria-label": t11,
			children: [
				t12,
				t13,
				t40
			]
		});
		$[162] = t10;
		$[163] = t11;
		$[164] = t12;
		$[165] = t13;
		$[166] = t40;
		$[167] = t41;
	} else t41 = $[167];
	return t41;
}
function _temp8$1(event) {
	return [...event.tickets];
}
function _temp7$1() {
	return getApiSupermeshDelivery();
}
function _temp6$1() {
	return getApiSupermeshSubscription();
}
function _temp5$1() {
	return getApiSupermeshThread();
}
function _temp4$1() {
	return getApiSupermeshTrigger();
}
function _temp3$2() {
	return getApiSupermeshProject();
}
function _temp2$4(state_0) {
	return state_0.trigger.focusTriggerId;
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
					},
					{
						id: "qq",
						label: t("triggerQq")
					},
					{
						id: "wechat",
						label: t("triggerWechat")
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
	const $ = (0, react_compiler_runtime.c)(94);
	const { topic } = t0;
	const { t } = useTranslation();
	const { openThread } = useActions();
	const record = topic.latest;
	const Icon = record.channel === "github" ? GitHubIcon : record.channel === "feishu" ? FeishuIcon : record.channel === "qq" ? QQIcon : record.channel === "wechat" ? WeChatIcon : GitLabIcon;
	const status = STATUSES[deliveryStatus({
		...record,
		deliveries: topic.events.flatMap(_temp$5)
	})];
	let t1;
	if ($[0] !== record.channel || $[1] !== t) {
		t1 = record.channel === "feishu" ? t("triggerFeishu") : record.channel === "qq" ? t("triggerQq") : record.channel === "wechat" ? t("triggerWechat") : record.channel === "github" ? "GitHub" : "GitLab";
		$[0] = record.channel;
		$[1] = t;
		$[2] = t1;
	} else t1 = $[2];
	const channel = t1;
	let t2;
	let threadLabel;
	if ($[3] !== record.channel || $[4] !== record.thread || $[5] !== t) {
		threadLabel = formatTriggerThreadLabel(record.thread, record.channel, t);
		t2 = sanitizeChatTitle(record.thread.title, threadLabel.text);
		$[3] = record.channel;
		$[4] = record.thread;
		$[5] = t;
		$[6] = t2;
		$[7] = threadLabel;
	} else {
		t2 = $[6];
		threadLabel = $[7];
	}
	const title = t2;
	let t3;
	if ($[8] !== record.text) {
		t3 = sanitizeChatText(record.text);
		$[8] = record.text;
		$[9] = t3;
	} else t3 = $[9];
	const preview = t3;
	let t4;
	if ($[10] !== record.actor) {
		t4 = formatActorDisplay(record.actor);
		$[10] = record.actor;
		$[11] = t4;
	} else t4 = $[11];
	const actor = t4;
	let t5;
	if ($[12] !== openThread || $[13] !== record.thread.id) {
		t5 = () => openThread(record.thread.id);
		$[12] = openThread;
		$[13] = record.thread.id;
		$[14] = t5;
	} else t5 = $[14];
	let t6;
	if ($[15] !== t) {
		t6 = t("triggerOpenTopic");
		$[15] = t;
		$[16] = t6;
	} else t6 = $[16];
	const t7 = `${t6} ${title}`;
	let t8;
	if ($[17] !== Icon) {
		t8 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Icon, {
			width: 18,
			height: 18
		});
		$[17] = Icon;
		$[18] = t8;
	} else t8 = $[18];
	let t9;
	if ($[19] !== channel || $[20] !== t8) {
		t9 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-(--dsw-alias-card-fill)",
			title: channel,
			children: t8
		});
		$[19] = channel;
		$[20] = t8;
		$[21] = t9;
	} else t9 = $[21];
	let t10;
	if ($[22] !== title) {
		t10 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "min-w-0 font-medium text-(--dsw-alias-label-primary) underline-offset-4 group-hover/topic:underline",
			children: title
		});
		$[22] = title;
		$[23] = t10;
	} else t10 = $[23];
	let t11;
	if ($[24] !== threadLabel.text || $[25] !== threadLabel.title) {
		t11 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			title: threadLabel.title,
			className: "whitespace-nowrap text-xs text-(--dsw-alias-label-tertiary)",
			children: threadLabel.text
		});
		$[24] = threadLabel.text;
		$[25] = threadLabel.title;
		$[26] = t11;
	} else t11 = $[26];
	const t12 = KINDS[record.kind];
	let t13;
	if ($[27] !== t || $[28] !== t12) {
		t13 = t(t12);
		$[27] = t;
		$[28] = t12;
		$[29] = t13;
	} else t13 = $[29];
	let t14;
	if ($[30] !== t13) {
		t14 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
			tone: "neutral",
			children: t13
		});
		$[30] = t13;
		$[31] = t14;
	} else t14 = $[31];
	let t15;
	if ($[32] !== record.mentioned || $[33] !== t) {
		t15 = record.mentioned && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
			tone: "info",
			children: t("triggerMentioned")
		});
		$[32] = record.mentioned;
		$[33] = t;
		$[34] = t15;
	} else t15 = $[34];
	let t16;
	if ($[35] !== t10 || $[36] !== t11 || $[37] !== t14 || $[38] !== t15) {
		t16 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
			className: "flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] leading-5",
			children: [
				t10,
				t11,
				t14,
				t15
			]
		});
		$[35] = t10;
		$[36] = t11;
		$[37] = t14;
		$[38] = t15;
		$[39] = t16;
	} else t16 = $[39];
	let t17;
	if ($[40] !== preview) {
		t17 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "mt-1 block truncate text-xs leading-5 text-(--dsw-alias-label-secondary)",
			children: preview
		});
		$[40] = preview;
		$[41] = t17;
	} else t17 = $[41];
	let t18;
	if ($[42] !== channel) {
		t18 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: channel });
		$[42] = channel;
		$[43] = t18;
	} else t18 = $[43];
	let t19;
	if ($[44] === Symbol.for("react.memo_cache_sentinel")) {
		t19 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			"aria-hidden": "true",
			children: "·"
		});
		$[44] = t19;
	} else t19 = $[44];
	const t20 = record.actor || void 0;
	let t21;
	if ($[45] !== actor || $[46] !== t20) {
		t21 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			title: t20,
			className: "whitespace-nowrap",
			children: actor
		});
		$[45] = actor;
		$[46] = t20;
		$[47] = t21;
	} else t21 = $[47];
	let t22;
	if ($[48] !== record.human || $[49] !== t) {
		t22 = !record.human && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("triggerAutomated") });
		$[48] = record.human;
		$[49] = t;
		$[50] = t22;
	} else t22 = $[50];
	let t23;
	if ($[51] === Symbol.for("react.memo_cache_sentinel")) {
		t23 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			"aria-hidden": "true",
			children: "·"
		});
		$[51] = t23;
	} else t23 = $[51];
	let t24;
	if ($[52] !== t || $[53] !== topic.events.length) {
		t24 = t("triggerEventCount", { count: topic.events.length });
		$[52] = t;
		$[53] = topic.events.length;
		$[54] = t24;
	} else t24 = $[54];
	let t25;
	if ($[55] !== t24) {
		t25 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t24 });
		$[55] = t24;
		$[56] = t25;
	} else t25 = $[56];
	let t26;
	if ($[57] !== record.thread.project) {
		t26 = record.thread.project && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			"aria-hidden": "true",
			children: "·"
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "[overflow-wrap:anywhere]",
			children: record.thread.project
		})] });
		$[57] = record.thread.project;
		$[58] = t26;
	} else t26 = $[58];
	let t27;
	if ($[59] !== t18 || $[60] !== t21 || $[61] !== t22 || $[62] !== t25 || $[63] !== t26) {
		t27 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
			className: "mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] leading-4 text-(--dsw-alias-label-tertiary)",
			children: [
				t18,
				t19,
				t21,
				t22,
				t23,
				t25,
				t26
			]
		});
		$[59] = t18;
		$[60] = t21;
		$[61] = t22;
		$[62] = t25;
		$[63] = t26;
		$[64] = t27;
	} else t27 = $[64];
	let t28;
	if ($[65] !== t16 || $[66] !== t17 || $[67] !== t27) {
		t28 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
			className: "min-w-0 flex-1",
			children: [
				t16,
				t17,
				t27
			]
		});
		$[65] = t16;
		$[66] = t17;
		$[67] = t27;
		$[68] = t28;
	} else t28 = $[68];
	const t29 = status.tone;
	let t30;
	if ($[69] !== status.label || $[70] !== t) {
		t30 = t(status.label);
		$[69] = status.label;
		$[70] = t;
		$[71] = t30;
	} else t30 = $[71];
	let t31;
	if ($[72] !== status.tone || $[73] !== t30) {
		t31 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
			tone: t29,
			children: t30
		});
		$[72] = status.tone;
		$[73] = t30;
		$[74] = t31;
	} else t31 = $[74];
	const t32 = record.at;
	const t33 = record.at;
	let t34;
	if ($[75] !== record.at) {
		t34 = record.at.slice(11, 16);
		$[75] = record.at;
		$[76] = t34;
	} else t34 = $[76];
	let t35;
	if ($[77] !== record.at || $[78] !== t34) {
		t35 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("time", {
			dateTime: t32,
			title: t33,
			className: "text-[11px] text-(--dsw-alias-label-tertiary) tabular-nums",
			children: t34
		});
		$[77] = record.at;
		$[78] = t34;
		$[79] = t35;
	} else t35 = $[79];
	let t36;
	if ($[80] !== t) {
		t36 = t("triggerOpenTopic");
		$[80] = t;
		$[81] = t36;
	} else t36 = $[81];
	let t37;
	if ($[82] !== t36) {
		t37 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "text-[11px] text-(--dsw-alias-label-tertiary)",
			children: t36
		});
		$[82] = t36;
		$[83] = t37;
	} else t37 = $[83];
	let t38;
	if ($[84] !== t31 || $[85] !== t35 || $[86] !== t37) {
		t38 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
			className: "flex shrink-0 flex-col items-end gap-2",
			children: [
				t31,
				t35,
				t37
			]
		});
		$[84] = t31;
		$[85] = t35;
		$[86] = t37;
		$[87] = t38;
	} else t38 = $[87];
	let t39;
	if ($[88] !== t28 || $[89] !== t38 || $[90] !== t5 || $[91] !== t7 || $[92] !== t9) {
		t39 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("li", {
			className: "border-t border-(--dsw-alias-border-l3) first:border-t-0",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
				type: "button",
				onClick: t5,
				"aria-label": t7,
				className: "group/topic flex w-full cursor-pointer items-start gap-3 rounded-xl border-0 bg-transparent p-4 text-left font-[inherit] outline-none transition-colors hover:bg-(--dsw-alias-card-fill) focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--dsw-alias-state-business-primary)",
				children: [
					t9,
					t28,
					t38
				]
			})
		});
		$[88] = t28;
		$[89] = t38;
		$[90] = t5;
		$[91] = t7;
		$[92] = t9;
		$[93] = t39;
	} else t39 = $[93];
	return t39;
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
		kind: "chat",
		label: "tabChats"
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
	const $ = (0, react_compiler_runtime.c)(134);
	const { t } = useTranslation();
	const ctx = useDshContext();
	const client = (0, _tanstack_react_query.useQueryClient)();
	let t0;
	if ($[0] !== client || $[1] !== ctx.layout || $[2] !== ctx.uiWorkspace) {
		t0 = async () => {
			const navigation = ctx.layout.beginNavigation();
			const result = await putApiSupermeshSessionMain();
			if (!result || typeof result.sessionId !== "string" || !result.sessionId.trim()) throw new Error(result && "message" in result && typeof result.message === "string" ? result.message : "打开主会话失败");
			client.invalidateQueries({ queryKey: keys.sessionRole });
			if (!navigation.aborted) ctx.uiWorkspace.openSession(result.sessionId);
		};
		$[0] = client;
		$[1] = ctx.layout;
		$[2] = ctx.uiWorkspace;
		$[3] = t0;
	} else t0 = $[3];
	const [opening, openMain] = useAsyncFn(t0);
	const [projectMenuOpen, setProjectMenuOpen] = (0, react.useState)(false);
	let t1;
	if ($[4] === Symbol.for("react.memo_cache_sentinel")) {
		t1 = {
			queryKey: keys.project,
			queryFn: _temp$2
		};
		$[4] = t1;
	} else t1 = $[4];
	const projects = (0, _tanstack_react_query.useQuery)(t1);
	let t2;
	if ($[5] !== client || $[6] !== ctx.layout || $[7] !== ctx.uiWorkspace || $[8] !== t) {
		t2 = async (projectId) => {
			const navigation_0 = ctx.layout.beginNavigation();
			const result_0 = await putApiSupermeshProjectIdSession({ id: encodeURIComponent(projectId) });
			if (!result_0 || typeof result_0.sessionId !== "string" || !result_0.sessionId.trim()) throw new Error(result_0 && "message" in result_0 && typeof result_0.message === "string" ? result_0.message : t("openProjectSessionFailed"));
			client.invalidateQueries({ queryKey: keys.project });
			client.invalidateQueries({ queryKey: keys.sessionRole });
			if (!navigation_0.aborted) ctx.uiWorkspace.openSession(result_0.sessionId);
		};
		$[5] = client;
		$[6] = ctx.layout;
		$[7] = ctx.uiWorkspace;
		$[8] = t;
		$[9] = t2;
	} else t2 = $[9];
	const [openingProject, openProject] = useAsyncFn(t2);
	let availableProjects;
	let t3;
	if ($[10] !== projects.data) {
		availableProjects = [...projects.data ?? []].filter(_temp2$1).sort(_temp3);
		t3 = availableProjects.map(_temp4);
		$[10] = projects.data;
		$[11] = availableProjects;
		$[12] = t3;
	} else {
		availableProjects = $[11];
		t3 = $[12];
	}
	const projectItems = t3;
	let t4;
	if ($[13] === Symbol.for("react.memo_cache_sentinel")) {
		t4 = {
			queryKey: keys.setting,
			queryFn: _temp5
		};
		$[13] = t4;
	} else t4 = $[13];
	const settings = (0, _tanstack_react_query.useQuery)(t4);
	let t5;
	if ($[14] !== client) {
		t5 = {
			mutationFn: _temp6,
			onSettled: () => client.invalidateQueries({ queryKey: keys.setting })
		};
		$[14] = client;
		$[15] = t5;
	} else t5 = $[15];
	const togglePush = (0, _tanstack_react_query.useMutation)(t5);
	const selectedTicketId = useStore(_temp7);
	const page = useStore(_temp8);
	const overviewView = useStore(_temp9);
	const graphFullscreen = useStore(_temp0) && page === "overview" && overviewView === "hierarchy";
	const { go: navigate } = useActions();
	const t6 = (0, react.useId)();
	let t7;
	if ($[16] !== t6) {
		t7 = t6.replaceAll(":", "");
		$[16] = t6;
		$[17] = t7;
	} else t7 = $[17];
	const tabsId = t7;
	let t8;
	if ($[18] !== t || $[19] !== tabsId) {
		t8 = TABS.map((tab) => ({
			value: tab.kind,
			label: t(tab.label),
			id: `${tabsId}-${tab.kind}`,
			panelId: `${tabsId}-${tab.kind}-panel`
		}));
		$[18] = t;
		$[19] = tabsId;
		$[20] = t8;
	} else t8 = $[20];
	const items = t8;
	let t9;
	if ($[21] !== page) {
		t9 = tabOf(page);
		$[21] = page;
		$[22] = t9;
	} else t9 = $[22];
	const tab_0 = t9;
	const t10 = `box-border flex h-full min-h-0 w-full min-w-0 max-w-full flex-col items-center px-[clamp(20px,4vw,48px)] text-[13px] leading-5 text-(--dsw-alias-label-primary) [&_*]:box-border ${graphFullscreen ? "overflow-hidden" : "overflow-y-auto"}`;
	let t11;
	if ($[23] === Symbol.for("react.memo_cache_sentinel")) {
		t11 = { fontFamily: "var(--dsw-font-family, -apple-system, BlinkMacSystemFont, \"Segoe UI\", \"Microsoft YaHei\", sans-serif)" };
		$[23] = t11;
	} else t11 = $[23];
	let t12;
	if ($[24] !== t) {
		t12 = t("title");
		$[24] = t;
		$[25] = t12;
	} else t12 = $[25];
	let t13;
	if ($[26] !== t12) {
		t13 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h1", {
			className: "text-xl leading-7 font-semibold",
			children: t12
		});
		$[26] = t12;
		$[27] = t13;
	} else t13 = $[27];
	let t14;
	if ($[28] !== t) {
		t14 = t("desc");
		$[28] = t;
		$[29] = t14;
	} else t14 = $[29];
	let t15;
	if ($[30] !== t14) {
		t15 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "mt-1 text-[13px] leading-5 text-(--dsw-alias-label-secondary)",
			children: t14
		});
		$[30] = t14;
		$[31] = t15;
	} else t15 = $[31];
	let t16;
	if ($[32] !== t13 || $[33] !== t15) {
		t16 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "min-w-0",
			children: [t13, t15]
		});
		$[32] = t13;
		$[33] = t15;
		$[34] = t16;
	} else t16 = $[34];
	let t17;
	if ($[35] !== t) {
		t17 = t("inboxPush");
		$[35] = t;
		$[36] = t17;
	} else t17 = $[36];
	let t18;
	if ($[37] !== t17) {
		t18 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "text-[13px] leading-5 text-(--dsw-alias-label-secondary)",
			children: t17
		});
		$[37] = t17;
		$[38] = t18;
	} else t18 = $[38];
	const t19 = settings.data?.inboxPush ?? true;
	const t20 = !settings.data || togglePush.isPending;
	let t21;
	if ($[39] !== t) {
		t21 = t("inboxPush");
		$[39] = t;
		$[40] = t21;
	} else t21 = $[40];
	let t22;
	if ($[41] !== togglePush) {
		t22 = (inboxPush_0) => togglePush.mutate(inboxPush_0);
		$[41] = togglePush;
		$[42] = t22;
	} else t22 = $[42];
	let t23;
	if ($[43] !== t19 || $[44] !== t20 || $[45] !== t21 || $[46] !== t22) {
		t23 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Switch, {
			checked: t19,
			disabled: t20,
			label: t21,
			onChange: t22
		});
		$[43] = t19;
		$[44] = t20;
		$[45] = t21;
		$[46] = t22;
		$[47] = t23;
	} else t23 = $[47];
	const t24 = opening.loading;
	let t25;
	if ($[48] !== openMain) {
		t25 = () => void openMain();
		$[48] = openMain;
		$[49] = t25;
	} else t25 = $[49];
	let t26;
	if ($[50] !== t) {
		t26 = t("openMainSession");
		$[50] = t;
		$[51] = t26;
	} else t26 = $[51];
	let t27;
	if ($[52] !== opening.loading || $[53] !== t25 || $[54] !== t26) {
		t27 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
			variant: "outline",
			size: "sm",
			disabled: t24,
			onClick: t25,
			children: t26
		});
		$[52] = opening.loading;
		$[53] = t25;
		$[54] = t26;
		$[55] = t27;
	} else t27 = $[55];
	let t28;
	if ($[56] === Symbol.for("react.memo_cache_sentinel")) {
		t28 = () => setProjectMenuOpen(false);
		$[56] = t28;
	} else t28 = $[56];
	let t29;
	if ($[57] !== openProject) {
		t29 = (projectId_0) => {
			setProjectMenuOpen(false);
			openProject(projectId_0);
		};
		$[57] = openProject;
		$[58] = t29;
	} else t29 = $[58];
	const t30 = openingProject.loading;
	let t31;
	if ($[59] === Symbol.for("react.memo_cache_sentinel")) {
		t31 = () => setProjectMenuOpen(_temp1);
		$[59] = t31;
	} else t31 = $[59];
	let t32;
	if ($[60] !== t) {
		t32 = t("openProjectSession");
		$[60] = t;
		$[61] = t32;
	} else t32 = $[61];
	let t33;
	if ($[62] !== t32) {
		t33 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t32 });
		$[62] = t32;
		$[63] = t33;
	} else t33 = $[63];
	const t34 = `flex-none text-(--dsw-alias-label-tertiary) transition-transform duration-120 ${projectMenuOpen ? "rotate-180" : ""}`;
	let t35;
	if ($[64] !== t34) {
		t35 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconChevronDownOutlineRegular, {
			size: 14,
			className: t34
		});
		$[64] = t34;
		$[65] = t35;
	} else t35 = $[65];
	let t36;
	if ($[66] !== openingProject.loading || $[67] !== projectMenuOpen || $[68] !== t33 || $[69] !== t35) {
		t36 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(_deepseek_ai_dsh_client_ui_primitives.Button, {
			variant: "outline",
			size: "sm",
			disabled: t30,
			"aria-haspopup": "menu",
			"aria-expanded": projectMenuOpen,
			onClick: t31,
			children: [t33, t35]
		});
		$[66] = openingProject.loading;
		$[67] = projectMenuOpen;
		$[68] = t33;
		$[69] = t35;
		$[70] = t36;
	} else t36 = $[70];
	let t37;
	if ($[71] !== availableProjects || $[72] !== projects.error || $[73] !== projects.isLoading || $[74] !== t) {
		t37 = projects.isLoading ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "status",
			className: "m-0 px-3 py-2 text-xs leading-5 text-(--dsw-alias-label-secondary)",
			children: t("openProjectSessionLoading")
		}) : projects.error ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			className: "m-0 px-3 py-2 text-xs leading-5 text-(--dsw-alias-state-error-primary)",
			children: projects.error.message
		}) : availableProjects.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "m-0 px-3 py-2 text-xs leading-5 text-(--dsw-alias-label-secondary)",
			children: t("openProjectSessionEmpty")
		}) : null;
		$[71] = availableProjects;
		$[72] = projects.error;
		$[73] = projects.isLoading;
		$[74] = t;
		$[75] = t37;
	} else t37 = $[75];
	let t38;
	if ($[76] !== projectItems || $[77] !== projectMenuOpen || $[78] !== t29 || $[79] !== t36 || $[80] !== t37) {
		t38 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Menu, {
			open: projectMenuOpen,
			align: "end",
			portal: true,
			items: projectItems,
			onClose: t28,
			onSelect: t29,
			anchor: t36,
			children: t37
		});
		$[76] = projectItems;
		$[77] = projectMenuOpen;
		$[78] = t29;
		$[79] = t36;
		$[80] = t37;
		$[81] = t38;
	} else t38 = $[81];
	let t39;
	if ($[82] !== t18 || $[83] !== t23 || $[84] !== t27 || $[85] !== t38) {
		t39 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex items-center gap-2",
			children: [
				t18,
				t23,
				t27,
				t38
			]
		});
		$[82] = t18;
		$[83] = t23;
		$[84] = t27;
		$[85] = t38;
		$[86] = t39;
	} else t39 = $[86];
	let t40;
	if ($[87] !== t16 || $[88] !== t39) {
		t40 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "flex flex-wrap items-start justify-between gap-4",
			children: [t16, t39]
		});
		$[87] = t16;
		$[88] = t39;
		$[89] = t40;
	} else t40 = $[89];
	let t41;
	if ($[90] !== t) {
		t41 = t("tabsLabel");
		$[90] = t;
		$[91] = t41;
	} else t41 = $[91];
	let t42;
	if ($[92] !== items || $[93] !== navigate || $[94] !== t41 || $[95] !== tab_0) {
		t42 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "w-full min-w-0 overflow-x-auto",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.SegmentedTabs, {
				size: "sm",
				items,
				value: tab_0,
				onChange: navigate,
				label: t41,
				className: "w-fit"
			})
		});
		$[92] = items;
		$[93] = navigate;
		$[94] = t41;
		$[95] = tab_0;
		$[96] = t42;
	} else t42 = $[96];
	let t43;
	if ($[97] !== t40 || $[98] !== t42) {
		t43 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
			className: "flex w-full min-w-0 max-w-270 flex-none flex-col gap-5 pt-7",
			children: [t40, t42]
		});
		$[97] = t40;
		$[98] = t42;
		$[99] = t43;
	} else t43 = $[99];
	const t44 = `${tabsId}-${tab_0}-panel`;
	const t45 = `${tabsId}-${tab_0}`;
	let t46;
	if ($[100] !== opening.error) {
		t46 = opening.error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			children: opening.error.message
		});
		$[100] = opening.error;
		$[101] = t46;
	} else t46 = $[101];
	let t47;
	if ($[102] !== openingProject.error) {
		t47 = openingProject.error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			children: openingProject.error.message
		});
		$[102] = openingProject.error;
		$[103] = t47;
	} else t47 = $[103];
	let t48;
	if ($[104] !== settings.error) {
		t48 = settings.error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			children: settings.error.message
		});
		$[104] = settings.error;
		$[105] = t48;
	} else t48 = $[105];
	let t49;
	if ($[106] !== t || $[107] !== togglePush.error) {
		t49 = togglePush.error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			children: t("inboxPushFailed")
		});
		$[106] = t;
		$[107] = togglePush.error;
		$[108] = t49;
	} else t49 = $[108];
	let t50;
	if ($[109] === Symbol.for("react.memo_cache_sentinel")) {
		t50 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Case, {
			cond: "overview",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Overview, {})
		});
		$[109] = t50;
	} else t50 = $[109];
	let t51;
	if ($[110] === Symbol.for("react.memo_cache_sentinel")) {
		t51 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Case, {
			cond: "ticket",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Ticket, {})
		});
		$[110] = t51;
	} else t51 = $[110];
	const t52 = selectedTicketId ?? "none";
	let t53;
	if ($[111] !== t52) {
		t53 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Case, {
			cond: "ticket/detail",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TicketDetail, {}, t52)
		});
		$[111] = t52;
		$[112] = t53;
	} else t53 = $[112];
	let t54;
	if ($[113] === Symbol.for("react.memo_cache_sentinel")) {
		t54 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Case, {
			cond: "trigger",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Trigger, {})
		});
		$[113] = t54;
	} else t54 = $[113];
	let t55;
	if ($[114] === Symbol.for("react.memo_cache_sentinel")) {
		t55 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Case, {
			cond: "trigger/detail",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(TriggerDetail, {})
		});
		$[114] = t55;
	} else t55 = $[114];
	let t56;
	if ($[115] === Symbol.for("react.memo_cache_sentinel")) {
		t56 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Case, {
			cond: "chat",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Chat, {})
		});
		$[115] = t56;
	} else t56 = $[115];
	let t57;
	if ($[116] === Symbol.for("react.memo_cache_sentinel")) {
		t57 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Case, {
			cond: "channel",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Channel, {})
		});
		$[116] = t57;
	} else t57 = $[116];
	let t58;
	if ($[117] === Symbol.for("react.memo_cache_sentinel")) {
		t58 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Case, {
			cond: "channel/detail",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ChannelDetail, {})
		});
		$[117] = t58;
	} else t58 = $[117];
	let t59;
	if ($[118] === Symbol.for("react.memo_cache_sentinel")) {
		t59 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Case, {
			cond: "setting",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Setting, {})
		});
		$[118] = t59;
	} else t59 = $[118];
	let t60;
	if ($[119] !== page || $[120] !== t53) {
		t60 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Switch$8, {
			value: page,
			children: [
				t50,
				t51,
				t53,
				t54,
				t55,
				t56,
				t57,
				t58,
				t59
			]
		});
		$[119] = page;
		$[120] = t53;
		$[121] = t60;
	} else t60 = $[121];
	let t61;
	if ($[122] !== t44 || $[123] !== t45 || $[124] !== t46 || $[125] !== t47 || $[126] !== t48 || $[127] !== t49 || $[128] !== t60) {
		t61 = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			id: t44,
			role: "tabpanel",
			"aria-labelledby": t45,
			className: "mt-6 flex w-full min-w-0 max-w-270 flex-none flex-col gap-6",
			children: [
				t46,
				t47,
				t48,
				t49,
				t60
			]
		});
		$[122] = t44;
		$[123] = t45;
		$[124] = t46;
		$[125] = t47;
		$[126] = t48;
		$[127] = t49;
		$[128] = t60;
		$[129] = t61;
	} else t61 = $[129];
	let t62;
	if ($[130] !== t10 || $[131] !== t43 || $[132] !== t61) {
		t62 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "relative flex h-full min-h-0 w-full min-w-0 flex-col",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
				className: t10,
				style: t11,
				children: [t43, t61]
			})
		});
		$[130] = t10;
		$[131] = t43;
		$[132] = t61;
		$[133] = t62;
	} else t62 = $[133];
	return t62;
}
function _temp1(open) {
	return !open;
}
function _temp0(state_2) {
	return state_2.graph.fullscreen;
}
function _temp9(state_1) {
	return state_1.overview.view;
}
function _temp8(state_0) {
	return state_0.navigation.page;
}
function _temp7(state) {
	return state.navigation.ticketId;
}
function _temp6(inboxPush) {
	return patchApiSupermeshSetting({ inboxPush });
}
function _temp5() {
	return getApiSupermeshSetting();
}
function _temp4(project_0) {
	return {
		id: project_0.id,
		label: project_0.name
	};
}
function _temp3(left, right) {
	return Number(Boolean(right.enabled)) - Number(Boolean(left.enabled)) || left.name.localeCompare(right.name);
}
function _temp2$1(project) {
	return project.available !== false;
}
function _temp$2() {
	return getApiSupermeshProject();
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
			chat: {
				selected: null,
				channelFilter: "all",
				scopeFilter: "group",
				query: "",
				subTab: "messages"
			},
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
				focusTriggerId: null,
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
			draft.trigger.focusTriggerId = null;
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
			draft.trigger.focusTriggerId = null;
			draft.navigation.ticketId = null;
			draft.channel.selected = null;
			draft.graph.fullscreen = false;
			draft.navigation.page = "trigger/detail";
		},
		/** 从概览的受阻投递跳过来：打开话题详情，并让详情定位那条失败投递。 */
		openTriggerDelivery: (draft, threadId, triggerId) => {
			draft.trigger.selectedId = threadId;
			draft.trigger.focusTriggerId = triggerId;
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
		},
		selectChatRoom: (draft, room) => {
			draft.chat.selected = room;
		},
		setChatFilters: (draft, patch) => {
			Object.assign(draft.chat, patch);
		},
		setChatSubTab: (draft, subTab) => {
			draft.chat.subTab = subTab;
		}
	}
});
// src/client/ui/agent-preset/presets.ts
const INTERNAL = /* @__PURE__ */ new Set([
	"manager",
	"supervisor",
	"worker"
]);
const CODING_TOOLS = /* @__PURE__ */ new Set(["ptc", "minimal"]);
const INTERNAL_PRESET_ROLE = {
	manager: "project",
	supervisor: "supervisor",
	worker: "worker"
};
function isInternalPreset(id) {
	return id !== void 0 && INTERNAL.has(id);
}
function roleForInternalPreset(id) {
	return INTERNAL_PRESET_ROLE[id];
}
function selectablePresets(presets, codingTools) {
	return presets.filter((preset) => preset.broken === void 0 && !INTERNAL.has(preset.id) && (codingTools || !CODING_TOOLS.has(preset.id)));
}
function fallbackPreset(presets) {
	return presets.find((preset) => preset.isDefault)?.id ?? presets[0]?.id ?? "";
}
function reconcileBlankSessionPreset(input) {
	if (input.blank && isInternalPreset(input.actual)) return {
		kind: "locked",
		preset: input.actual
	};
	if (input.staged !== void 0) return {
		kind: "apply",
		preset: input.staged
	};
	if (!input.options.length) return { kind: "keep" };
	if (input.blank && input.actual !== void 0 && !input.options.some((preset) => preset.id === input.actual)) return {
		kind: "reconcile",
		preset: fallbackPreset(input.options)
	};
	if (input.actual !== void 0 && input.options.some((preset) => preset.id === input.actual)) return input.actual !== input.current ? {
		kind: "sync",
		preset: input.actual
	} : { kind: "keep" };
	return { kind: "keep" };
}
function resolveSeatPresentation(input) {
	if (isInternalPreset(input.sessionPreset)) return {
		kind: "readonly",
		role: roleForInternalPreset(input.sessionPreset)
	};
	if (input.lockedPreset !== null) return {
		kind: "readonly",
		role: roleForInternalPreset(input.lockedPreset)
	};
	if (input.sessionRole !== null) return {
		kind: "readonly",
		role: input.sessionRole
	};
	if (input.options.length === 0) return { kind: "hidden" };
	return {
		kind: "picker",
		chosen: input.options.find((option) => option.id === input.current) ?? input.options[0]
	};
}
// src/client/ui/session-role/role.ts
const ROLE_COPY = {
	main: {
		labelKey: "sessionRoleMain",
		hintKey: "sessionRoleMainHint",
		tone: "info"
	},
	project: {
		labelKey: "sessionRoleProject",
		hintKey: "sessionRoleProjectHint",
		tone: "info"
	},
	supervisor: {
		labelKey: "sessionRoleSupervisor",
		hintKey: "sessionRoleSupervisorHint",
		tone: "info"
	},
	worker: {
		labelKey: "sessionRoleWorker",
		hintKey: "sessionRoleWorkerHint",
		tone: "warning"
	}
};
function sessionRoleCopy(role) {
	return ROLE_COPY[role];
}
/** 会话真实角色：插件按 session.resolve 对齐后的角色表优先，预设只用来兜底刚建出的空白角色会话。 */
function resolveSessionRole(sessionId, sessions, sessionPreset) {
	if (sessionId !== void 0) {
		const matched = sessions?.find((item) => item.sessionId === sessionId);
		if (matched) return matched.role;
	}
	if (sessionPreset === "manager") return "project";
	if (sessionPreset === "supervisor") return "supervisor";
	if (sessionPreset === "worker") return "worker";
	return null;
}
// src/client/ui/agent-preset/seat.tsx
const REFUSAL_HOLD_MS = 8e3;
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
function RoleGlyph(t0) {
	const $ = (0, react_compiler_runtime.c)(4);
	const { role } = t0;
	if (role === "main") {
		let t1;
		if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
			t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(GitForkIcon, {
				width: 14,
				height: 14,
				className: "shrink-0"
			});
			$[0] = t1;
		} else t1 = $[0];
		return t1;
	}
	if (role === "project") {
		let t1;
		if ($[1] === Symbol.for("react.memo_cache_sentinel")) {
			t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Layers2Icon, {
				width: 14,
				height: 14,
				className: "shrink-0"
			});
			$[1] = t1;
		} else t1 = $[1];
		return t1;
	}
	if (role === "supervisor") {
		let t1;
		if ($[2] === Symbol.for("react.memo_cache_sentinel")) {
			t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(UsersRoundIcon, {
				width: 14,
				height: 14,
				className: "shrink-0"
			});
			$[2] = t1;
		} else t1 = $[2];
		return t1;
	}
	let t1;
	if ($[3] === Symbol.for("react.memo_cache_sentinel")) {
		t1 = /* @__PURE__ */ (0, react_jsx_runtime.jsx)(AgentIcon, {
			width: 14,
			height: 14,
			className: "shrink-0"
		});
		$[3] = t1;
	} else t1 = $[3];
	return t1;
}
var PresetSeatController = class {
	ctx;
	developerTools;
	store = (0, _deepseek_ai_dsh_client_store.createSnapshotStore)({
		options: [],
		current: "",
		lockedPreset: null,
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
		const actual = presetOf$1(this.mainBlankSession());
		if (isInternalPreset(actual)) {
			this.staged = void 0;
			this.set({
				options,
				current: actual,
				lockedPreset: actual,
				error: null
			});
			return;
		}
		this.set({
			options,
			current: this.staged ?? actual ?? fallbackPreset(options),
			lockedPreset: null,
			error: null
		});
		this.reconcile();
	}
	select(id) {
		if (this.store.getSnapshot().busy || isInternalPreset(presetOf$1(this.mainBlankSession())) || !this.store.getSnapshot().options.some((preset) => preset.id === id)) return;
		this.staged = id;
		this.set({
			current: id,
			lockedPreset: null,
			error: null
		});
		this.apply();
	}
	reconcile() {
		const state = this.store.getSnapshot();
		const session = this.mainBlankSession();
		const actual = presetOf$1(session);
		const decision = reconcileBlankSessionPreset({
			blank: Boolean(session?.blank),
			actual,
			options: state.options,
			staged: this.staged,
			current: state.current
		});
		if (decision.kind === "locked") {
			this.staged = void 0;
			if (state.lockedPreset !== decision.preset || state.current !== decision.preset) this.set({
				lockedPreset: decision.preset,
				current: decision.preset
			});
			return;
		}
		if (decision.kind === "apply") {
			if (state.lockedPreset !== null) this.set({ lockedPreset: null });
			this.apply();
			return;
		}
		if (decision.kind === "reconcile") {
			if (state.lockedPreset !== null) this.set({ lockedPreset: null });
			this.select(decision.preset);
			return;
		}
		if (decision.kind === "sync") {
			this.set({
				lockedPreset: null,
				current: decision.preset
			});
			return;
		}
		if (state.lockedPreset !== null) this.set({ lockedPreset: null });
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
		const actual = presetOf$1(session);
		if (isInternalPreset(actual)) {
			this.staged = void 0;
			this.set({
				lockedPreset: actual,
				current: actual
			});
			return;
		}
		if (actual === staged) {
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
			current: presetOf$1(session) ?? fallbackPreset(this.store.getSnapshot().options)
		});
	}
};
function PresetSeat({ sessionId, useSessions, useSessionRetainInfo, load, select, dismiss, usePresetSeat, t }) {
	const main = useSessionRetainInfo((info) => sessionId === void 0 || (info?.retainedBy.mainView ?? 0) > 0);
	const sessionPreset = useSessions((snapshot) => sessionId === void 0 ? void 0 : presetOf$1(snapshot.byId[sessionId]));
	const roles = (0, _tanstack_react_query.useQuery)({
		queryKey: keys.sessionRole,
		queryFn: () => getApiSupermeshSessionRole(),
		enabled: main && sessionId !== void 0
	});
	const state = usePresetSeat((snapshot_0) => snapshot_0);
	const [open, setOpen] = (0, react.useState)(false);
	(0, react.useEffect)(() => {
		if (main) load();
	}, [main, load]);
	if (!main) return null;
	const sessionRole = resolveSessionRole(sessionId, roles.data?.sessions, sessionPreset);
	const presentation = resolveSeatPresentation({
		sessionPreset,
		lockedPreset: state.lockedPreset,
		sessionRole,
		options: state.options,
		current: state.current
	});
	if (presentation.kind === "hidden") return null;
	if (presentation.kind === "readonly") {
		const copy = sessionRoleCopy(presentation.role);
		return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
			className: "inline-flex min-h-7 max-w-60 min-w-0 items-center gap-1.5 px-1.5 text-[13px] leading-5 font-medium whitespace-nowrap text-(--dsw-alias-label-secondary)",
			title: t(copy.hintKey),
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(RoleGlyph, { role: presentation.role }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
				tone: copy.tone,
				children: t(copy.labelKey)
			})]
		});
	}
	const chosenText = presetText(presentation.chosen, t);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Menu, {
		open: open && state.options.length > 0,
		onClose: () => {
			setOpen(false);
		},
		items: state.options.map((option) => {
			const text = presetText(option, t);
			return {
				id: option.id,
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
function presetOf$1(session) {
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
// src/client/ui/session-role/header-badge.tsx
function presetOf(session) {
	const value = session?.projectionValues?.agentPreset;
	return typeof value === "string" ? value : void 0;
}
function SessionRoleHeaderBadge({ sessionId, useSessions }) {
	const { t } = useTranslation();
	const sessionPreset = useSessions((snapshot) => presetOf(snapshot.byId[sessionId]));
	const { data } = (0, _tanstack_react_query.useQuery)({
		queryKey: keys.sessionRole,
		queryFn: () => getApiSupermeshSessionRole()
	});
	const role = resolveSessionRole(sessionId, data?.sessions, sessionPreset);
	if (role !== "worker") return null;
	const copy = sessionRoleCopy(role);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
		className: "inline-flex shrink-0 items-center",
		title: t(copy.hintKey),
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
			tone: copy.tone,
			children: t(copy.labelKey)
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
	}, (props) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_tanstack_react_query.QueryClientProvider, {
		client,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PresetSeat, { ...props })
	})));
	ctx.slots.inject("conversation.session.header.actions", () => ctx.slots.register({
		name: "conversation.session.header.actions",
		id: `${PANEL_ID}:role-badge`,
		order: 10,
		locale: NS
	}, (props) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_tanstack_react_query.QueryClientProvider, {
		client,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PluginContext.Provider, {
			value: {
				ctx,
				t: props.t
			},
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SessionRoleHeaderBadge, {
				sessionId: props.sessionId,
				useSessions: props.useSessions
			})
		})
	})));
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