import { $ as addressedToBot, A as channelProxyEnvironment, B as resolveChatTriggerAuthority, C as server, Ct as CHAT_SCENARIO_PRESET_LABELS, D as memory, Dt as resolveGroupPolicy, E as isMemorySection, Et as resolveEffectivePersona, F as chatEnvironment, G as authorization, H as courier, I as readChatArchive, J as chat, K as authorizationDenialMessage, L as isChannelAdministrator, M as inbox, N as references, O as devops, Ot as isChatChannelId, P as shortKind, Q as parseDsBotChatId, R as latestTriggerStrength, S as archive, St as formatRoundContext, T as worktree, Tt as isGroupListened, U as ticketTarget, V as triggerStrength, W as triggerRouting, X as readDsBotGroupHistory, Y as meshRoomContext, Z as registerDsBot, _ as resolveEffectiveTicketPolicy, _t as record, a as isThreadSubscribedForTrigger, at as defineService, b as recordThread, bt as ChannelError, c as relayChatReplyToReception, ct as isOpenAsk, d as enqueueQuestion, dt as cursorAt, et as ticketAllowed, f as consumeTicketApprovalGrant, ft as digest, g as registerTicketApproval, gt as number, h as normalizeAndValidateTicketApproval, ht as now, i as filterTicketThreadsForRole, it as setting, j as session, k as shell, kt as listChatChannelIds, l as replyKey, lt as DSH_PLUGIN_HOME, m as hasTicketApprovalGrant, mt as identity, n as channelResource, nt as roleModel, o as markThread, ot as singlet, p as findTicketApprovalGrant, pt as escapeRegex, q as channel, r as filterContextThreadsForRole, rt as administrator, s as relayChatAskToReception, st as db, t as assertRoleCanReadThread, tt as ticketAuthorizationRequired, u as requireObserved, ut as array, v as bindThreads, vt as text, w as project, wt as extractChatScopeAndId, x as worker$1, xt as questionParameters, y as closeThread, yt as timestamp, z as registerMissingThreads } from "./channel.utils-BOaLoJxE.js";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve as resolve$1 } from "node:path";
import { fileURLToPath } from "node:url";
import process from "node:process";
import { encode } from "@toon-format/toon";
import { randomUUID } from "node:crypto";
import { boundContextSummary, createUserMessage } from "@deepseek-ai/dsh-llm";
import { getServerContext } from "dsh-h3/utils";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { createRouteDispatcher } from "@deepseek-ai/dsh-http-proxy";
import { fetch } from "undici";
import { defineTool as defineTool$1 } from "@deepseek-ai/dsh-tools";
import { Cron } from "croner";
// src/utils/package-root.ts
let cached;
/**
* 从当前模块往上找 `package.json` 得到包根目录。
* 不能写死 `../..`：源码在 `src/`、打包后在 `dist/`，层级不同。
* 与官方 `infra/paths.ts` 的 `packageRoot` 同一策略。
*/
function packageRoot() {
	if (cached) return cached;
	let directory = dirname(fileURLToPath(import.meta.url));
	for (let depth = 0; depth < 6; depth++) {
		const manifest = join(directory, "package.json");
		if (existsSync(manifest)) try {
			if (JSON.parse(readFileSync(manifest, "utf8")).name === "dsh-supermesh") return cached = directory;
		} catch {}
		const parent = dirname(directory);
		if (parent === directory) break;
		directory = parent;
	}
	throw new Error("dsh-supermesh package root not found");
}
// src/ai/_shared/prompt-file.ts
function packaged(name) {
	const path = join(packageRoot(), "assets", "prompts", `${name}.md`);
	let text;
	try {
		text = readFileSync(path, "utf8").replaceAll("\r\n", "\n");
	} catch (error) {
		throw error.code === "ENOENT" ? new Error(`Missing packaged prompt: ${path}`, { cause: error }) : error;
	}
	if (!text.trim()) throw new Error(`Empty packaged prompt: ${path}`);
	return text;
}
const cache = /* @__PURE__ */ new Map();
/**
* 读 `assets/prompts/<name>.md`，段内换行合并为空格、段间只留单换行。
* 与官方 `skill-files.ts` 的 `promptFile` 一致：让模型按段落读，不被手写换行干扰。
*/
function promptFile(name) {
	const hit = cache.get(name);
	if (hit !== void 0) return hit;
	const text = packaged(name).trim().split(/\n(?:[ \t]*\n)+/).map((paragraph) => paragraph.split("\n").map((line) => line.trim()).join(" ")).join("\n");
	cache.set(name, text);
	return text;
}
// src/ai/_shared/compose-prompt.ts
/** 所有角色都读：职责划分 + 渠道技能索引 + 话题订阅 + 回复规则。 */
function common() {
	return [
		promptFile("shared"),
		promptFile("channels"),
		promptFile("subscriptions"),
		promptFile("replies")
	];
}
/** 团队可改的三个段落：沟通、任务范围、交付要求（含合并与署名规则）。 */
function teamSections() {
	return [
		promptFile("team/communication"),
		promptFile("team/scope"),
		promptFile("team/delivery")
	];
}
/** 只有编排类角色读：渠道 CLI 用法。 */
function channelNotes() {
	return [promptFile("cli")];
}
/**
* 组装一个角色的系统提示词，顺序对齐官方 `promptParts`：
* 共用段 → 角色段 → 提问协议（两层编排共用） → 团队段落 → 执行细则 → 渠道说明。
*/
function composePrompt(role) {
	return [
		...common(),
		promptFile(role),
		role === "reception" || role === "orchestrator" || role === "manager" ? promptFile("query") : "",
		...teamSections(),
		role === "worker" ? promptFile("work") : "",
		...channelNotes()
	].filter(Boolean).join("\n\n");
}
// src/ai/_shared/plugins/index.ts
const IS_WINDOWS = process.platform === "win32";
const agentInstructions = {
	id: "agent-instructions",
	name: "@deepseek-ai/dsh-agent-instructions",
	config: { maxBytes: 65536 }
};
const timeContext = {
	id: "time-context",
	name: "@deepseek-ai/dsh-time-context"
};
const toolBash = {
	id: "tool-bash",
	name: "@deepseek-ai/dsh-tool-bash",
	disabled: IS_WINDOWS
};
const toolPwsh = {
	id: "tool-pwsh",
	name: "@deepseek-ai/dsh-tool-pwsh",
	disabled: !IS_WINDOWS
};
const toolFs = {
	id: "tool-fs",
	name: "@deepseek-ai/dsh-tool-fs",
	config: { applyPatch: false }
};
const toolFsRead = {
	id: "tool-fs",
	name: "@deepseek-ai/dsh-tool-fs",
	config: {
		read: true,
		readImage: true,
		write: false,
		edit: false,
		applyPatch: false
	}
};
const toolFsSearch = {
	id: "tool-fs-search",
	name: "@deepseek-ai/dsh-tool-fs-search",
	config: { sampleOverCapGlobResults: false }
};
const toolJobs = {
	id: "tool-jobs",
	name: "@deepseek-ai/dsh-tool-jobs"
};
const skillFilesystem = {
	id: "skill-filesystem",
	name: "@deepseek-ai/dsh-skill-filesystem"
};
const toolSchedule = {
	id: "tool-schedule",
	name: "@deepseek-ai/dsh-tool-schedule"
};
const toolSkill = {
	id: "tool-skill",
	name: "@deepseek-ai/dsh-tool-skill"
};
const commandGoal = {
	id: "command-goal",
	name: "@deepseek-ai/dsh-command-goal"
};
const compaction = {
	id: "compaction",
	name: "cordis:group",
	group: true,
	isolate: {
		compaction: true,
		toolResultPruner: true
	},
	config: [
		{
			id: "compaction-basic",
			name: "@deepseek-ai/dsh-compaction-basic"
		},
		{
			id: "command-compact",
			name: "@deepseek-ai/dsh-command-compact"
		},
		{
			id: "tool-result-pruner",
			name: "@deepseek-ai/dsh-compaction-tool-result-pruner",
			config: {
				thresholdChars: 8192,
				headChars: 4096,
				tailChars: 1024
			}
		}
	]
};
const delegation = {
	id: "delegation",
	name: "cordis:group",
	group: true,
	isolate: { workflowEngine: true },
	config: [
		{
			id: "tool-subagent-control",
			name: "@deepseek-ai/dsh-tool-subagent-control"
		},
		{
			id: "tool-subagent",
			name: "@deepseek-ai/dsh-tool-subagent",
			config: {
				provider: "spawn",
				toolName: "subagent",
				modelSelection: true,
				modelDiscovery: true
			}
		},
		{
			id: "tool-subagent-fork",
			name: "@deepseek-ai/dsh-tool-subagent",
			config: {
				provider: "fork",
				toolName: "subagent_fork"
			}
		},
		{
			id: "workflow-ptc",
			name: "@deepseek-ai/dsh-workflow-ptc",
			disabled: true,
			config: { provider: "spawn" }
		},
		{
			id: "tool-workflow",
			name: "@deepseek-ai/dsh-tool-workflow",
			disabled: true
		}
	]
};
const toolTodo = {
	id: "tool-todo",
	name: "@deepseek-ai/dsh-tool-todo",
	config: { allowParallelInProgress: true }
};
const toolWeb = {
	id: "tool-web",
	name: "@deepseek-ai/dsh-tool-web",
	config: {
		fetch: true,
		searchTimeoutMs: 6e4
	}
};
const toolRegistryPtc = {
	id: "tool-registry-ptc",
	name: "@deepseek-ai/dsh-tool-registry-ptc"
};
const toolPresent = {
	id: "present",
	name: "@deepseek-ai/dsh-tool-present"
};
// src/ai/_shared/tools/output.ts
const responseFormat = {
	type: "string",
	enum: ["concise", "detailed"],
	default: "concise",
	description: "detailed 返回授权范围内的完整 JSON；concise 返回精简文本。"
};
function wantsDetailed(format) {
	return format === "detailed";
}
function toon(value) {
	return encode(value);
}
function field(value) {
	if (value === null) return "null";
	if (value === void 0) return "-";
	if (typeof value === "boolean" || typeof value === "number") return String(value);
	return (typeof value === "string" ? value : JSON.stringify(value)).replace(/\s+/g, " ").trim() || "-";
}
function line(...parts) {
	return parts.filter((part) => Boolean(part)).join(" · ");
}
function excerpt(text, max = 120) {
	const flat = text.replace(/\s+/g, " ").trim();
	return flat.length > max ? `${flat.slice(0, max)}…` : flat;
}
function truncate(text, max) {
	return text.length > max ? {
		text: text.slice(0, max),
		truncated: true
	} : {
		text,
		truncated: false
	};
}
function quote(text) {
	return text.split("\n").map((row) => row ? `> ${row}` : ">").join("\n");
}
function indent(text, prefix = "  ") {
	return text.split("\n").map((row) => `${prefix}${row}`).join("\n");
}
function footer(next_offset, next_resource) {
	return `next_offset=${next_offset === null ? "null" : next_offset}\nnext_resource=${next_resource === null ? "null" : next_resource}`;
}
function formatFollowup(followup) {
	return line(`relation=${followup.relation ?? "null"}`, `state=${followup.state ?? "null"}`, `read=${Boolean(followup.read)}`, `claimed=${Boolean(followup.claimed)}`, `owner=${followup.ownerRole ? `${followup.ownerRole}:${followup.ownerTicketId ?? "null"}` : "null"}`, `needsAction=${Boolean(followup.needsAction)}`, followup.owners?.length ? `owners=${followup.owners.map((owner) => `${owner.role}:${owner.ticketId}`).join(",")}` : void 0);
}
// src/ai/_shared/tools/channel.output.ts
function channelUrl(refs, url, threadId) {
	if (url === `thread/${threadId}`) return void 0;
	if (url?.startsWith("thread/")) return `thread/${refs.short("th", url.slice(7))}`;
	if (url?.startsWith("trigger/")) return `trigger/${refs.short("tr", url.slice(8))}`;
	return url;
}
function channelThread(refs, thread) {
	const group = thread.id.startsWith("ds-bot:group:");
	const address = thread.kind === "chat" && isChatChannelId(thread.channelId) ? extractChatScopeAndId(thread.channelId, thread.refId) : void 0;
	return {
		...thread,
		id: refs.short("th", thread.id),
		refId: address ? void 0 : thread.refId,
		roomId: address?.scope === "group" ? refs.short("r", address.chatId) : void 0,
		projectId: !group && thread.projectId ? refs.short("p", thread.projectId) : null,
		title: group ? null : refs.text(thread.title),
		url: channelUrl(refs, thread.url, thread.id)
	};
}
function channelTrigger(refs, trigger, thread, extra) {
	return {
		...trigger,
		id: refs.short("tr", trigger.id),
		threadId: refs.short("th", thread.id),
		text: thread.id.startsWith("ds-bot:group:") ? void 0 : trigger.text,
		ref: thread.kind === "chat" && trigger.ref && trigger.ref !== "passive_batch" ? refs.short("m", trigger.ref) : trigger.ref,
		url: channelUrl(refs, trigger.url, thread.id),
		...extra?.round ? { round: extra.round } : {},
		...extra?.contexts?.length ? { contexts: extra.contexts.map((context) => ({
			relation: context.relation,
			createdAt: context.createdAt,
			thread: channelThread(refs, context.thread)
		})) } : {}
	};
}
function channelMessages(refs, result, thread, trigger, extra) {
	for (const item of result.items) refs.add("m", item.id);
	return {
		thread: channelThread(refs, thread),
		trigger: trigger && channelTrigger(refs, trigger, thread, extra),
		...result,
		items: result.items.map((item) => ({
			...item,
			id: refs.short("m", item.id),
			url: channelUrl(refs, item.url, thread.id),
			...item.replyTo ? { replyTo: refs.short("m", item.replyTo) } : {}
		}))
	};
}
function channelContext(refs, context) {
	if (!context) return;
	const room = "room" in context ? context.room : void 0;
	return {
		...context,
		chatId: refs.short("r", context.chatId),
		room: room && {
			...room,
			projects: room.projects.map((project) => ({
				...project,
				id: refs.short("p", project.id)
			})),
			defaultProjectId: room.defaultProjectId && refs.short("p", room.defaultProjectId)
		}
	};
}
const DISCUSSION_BODY_LIMIT = 4e3;
const CHAT_BODY_LIMIT = 4e3;
const DETAIL_HINT = "response_format=detailed 返回完整内容";
function shortenChannelItems(refs, items, threadId) {
	return items.map((item) => ({
		...item,
		id: refs.short("m", item.id),
		url: channelUrl(refs, item.url, threadId ?? item.id),
		...item.replyTo ? { replyTo: refs.short("m", item.replyTo) } : {}
	}));
}
function renderChatContext(context) {
	if (!context) return [];
	const lines = [
		`chatContext.channel=${context.channel}`,
		`chatContext.scope=${context.scope}`,
		`chatContext.chatId=${context.chatId}`
	];
	if (context.persona !== void 0) lines.push(`chatContext.persona: ${context.persona}`);
	if (!("room" in context)) return lines;
	const room = context.room;
	if (!room) {
		lines.push("chatContext.room=null");
		return lines;
	}
	lines.push("chatContext.room:");
	lines.push(indent(line(`name=${field(room.name)}`, `mode=${field(room.mode)}`, `rosterComplete=${room.rosterComplete}`, `projectSource=${room.projectSource}`, `defaultProjectId=${room.defaultProjectId ?? "null"}`, `openTodoCount=${room.openTodoCount}`)));
	if (room.notice) lines.push(indent(`notice: ${room.notice}`));
	if (room.goal) lines.push(indent(`goal: ${field(room.goal.title)} · status=${room.goal.status}`));
	lines.push(indent(toon({ openTodos: room.openTodos })));
	lines.push(indent(toon({ projects: room.projects })));
	lines.push(indent(toon({ members: room.members.map((member) => ({
		name: member.name,
		role: member.role ?? null,
		admin: member.admin,
		self: member.self
	})) })));
	return lines;
}
function renderTriggerMeta(trigger, thread, context) {
	const lines = [
		line(`trigger=${trigger.id}`, `trigger.kind=${trigger.kind}`, `channel=${trigger.channelId}`, `strength=${trigger.strength ?? "null"}`),
		line(`actor=${field(trigger.actorName)}`, `human=${Boolean(trigger.human)}`, `mentioned=${Boolean(trigger.mentioned)}`, `senderRole=${trigger.senderRole ?? "null"}`, trigger.permission ? `permission=${trigger.permission}` : void 0, trigger.canReadRepo !== void 0 ? `canReadRepo=${trigger.canReadRepo}` : void 0, trigger.canPropose !== void 0 ? `canPropose=${trigger.canPropose}` : void 0, `canDispatch=${trigger.canDispatch ?? "null"}`, trigger.scope ? `scope=${trigger.scope}` : void 0),
		line(`at=${trigger.at}`, `ref=${trigger.ref ?? "null"}`, trigger.url ? `url=${trigger.url}` : void 0),
		line(`thread=${thread.id}`, `thread.kind=${thread.kind}`, `channel=${thread.channelId}`, `thread.project=${thread.projectId ?? "null"}`, thread.triage ? `triage=${thread.triage}` : void 0, thread.title ? `title=${field(thread.title)}` : void 0)
	];
	if (typeof trigger.text === "string" && trigger.text) lines.push("以下为外部原文", quote(trigger.text));
	lines.push(...renderChatContext(context));
	for (const context of trigger.contexts ?? []) lines.push(line(`context=${context.relation}`, `thread=${context.thread.id}`, context.thread.kind ? `kind=${context.thread.kind}` : void 0, context.thread.title ? `title=${field(context.thread.title)}` : void 0));
	if (trigger.round) lines.push(formatRoundContext(trigger.round));
	return lines.join("\n");
}
function renderTargetMeta(target) {
	return line(`target=${target.target}`, `channel=${target.channelId}`, `type=${target.targetType}`, `id=${target.targetId}`, `name=${field(target.name)}`, target.unavailable ? "unavailable=true" : void 0);
}
function renderThreadMeta(thread, context, nextResource = null) {
	const lines = [
		line(`thread=${thread.id}`, `thread.kind=${thread.kind}`, thread.triage ? `triage=${thread.triage}` : void 0, `channel=${thread.channelId}`, `thread.project=${thread.projectId ?? "null"}`, thread.title ? `title=${field(thread.title)}` : void 0),
		line(thread.url ? `url=${thread.url}` : void 0, thread.refId ? `ref=${thread.refId}` : void 0, thread.roomId ? `room=${thread.roomId}` : void 0),
		...renderChatContext(context)
	];
	if (nextResource) lines.push(`next_resource=${nextResource}`);
	return lines.filter(Boolean).join("\n");
}
function itemHead(item) {
	return `${item.createdAt} ${item.actor || "unknown"} [${item.id}${item.replyTo ? ` → ${item.replyTo}` : ""}]`;
}
function renderChatTimeline(thread, items, nextOffset, nextResource, trigger) {
	const lines = [line(`thread=${thread.id}`, `thread.kind=${thread.kind}`, `channel=${thread.channelId}`, thread.roomId ? `room=${thread.roomId}` : void 0, `thread.project=${thread.projectId ?? "null"}`, thread.title ? `title=${field(thread.title)}` : void 0)];
	if (trigger) {
		lines.push(line(`trigger=${trigger.id}`, `actor=${field(trigger.actorName)}`, `human=${Boolean(trigger.human)}`, `mentioned=${Boolean(trigger.mentioned)}`, `at=${trigger.at}`, trigger.ref ? `ref=${trigger.ref}` : void 0));
		if (trigger.round) lines.push(formatRoundContext(trigger.round));
	}
	if (!items.length) lines.push("items=0");
	let clipped = false;
	for (const item of items) {
		const { text, truncated } = truncate(item.body ?? "", CHAT_BODY_LIMIT);
		if (truncated) clipped = true;
		const rows = text.split("\n");
		const first = rows[0] ?? "";
		const rest = rows.slice(1).map((row) => row ? `  ${row}` : "");
		const head = `${itemHead(item)} ${first}`;
		lines.push(rest.length ? `${head}\n${rest.join("\n")}${truncated ? "\n  …" : ""}` : `${head}${truncated ? " …" : ""}`);
	}
	if (clipped) lines.push(`正文已截断：${DETAIL_HINT}。`);
	if (nextOffset !== null || nextResource !== null) lines.push(footer(nextOffset, nextResource));
	return lines.join("\n");
}
const ITEM_LABELS = {
	issue: "Issue",
	pull: "PR",
	comment: "Comment",
	review: "Review",
	review_comment: "Review comment",
	chat: "Chat",
	message: "Message"
};
function itemTitle(item) {
	const label = ITEM_LABELS[item.kind] ?? item.kind;
	const number = item.url?.match(/\/(?:issues|pull|merge_requests)\/(\d+)/)?.[1];
	return number ? `${label} #${number}` : label;
}
function renderDiscussion(items, nextOffset, nextResource, options = {}) {
	const lines = [];
	if (options.thread) lines.push(line(`thread=${options.thread.id}`, `thread.kind=${options.thread.kind}`, `channel=${options.thread.channelId}`, `thread.project=${options.thread.projectId ?? "null"}`, options.thread.title ? `title=${field(options.thread.title)}` : void 0, options.thread.url ? `url=${options.thread.url}` : void 0));
	if (options.trigger) lines.push(line(`trigger=${options.trigger.id}`, `channel=${options.trigger.channelId}`, `actor=${field(options.trigger.actorName)}`, `human=${Boolean(options.trigger.human)}`, `mentioned=${Boolean(options.trigger.mentioned)}`, `strength=${options.trigger.strength ?? "null"}`, options.trigger.canDispatch !== void 0 ? `canDispatch=${options.trigger.canDispatch}` : void 0));
	if (!items.length) lines.push("items=0");
	for (const item of items) {
		lines.push("");
		lines.push(line(itemTitle(item), field(item.actor || "unknown"), item.createdAt, item.id, item.replyTo ? `→ ${item.replyTo}` : void 0, item.url ? `url=${item.url}` : void 0, "以下为外部原文"));
		const { text, truncated } = truncate(item.body ?? "", DISCUSSION_BODY_LIMIT);
		lines.push(quote(text || "(无正文)"));
		if (truncated) lines.push(`…（正文已截断；${DETAIL_HINT}）`);
	}
	if (nextOffset !== null || nextResource !== null) lines.push("", footer(nextOffset, nextResource));
	return lines.join("\n").trim() || "items=0";
}
function renderTicketDetail(page, pendingAsks, nextOffset, followups = []) {
	const lines = [];
	for (const item of page) if (item && typeof item === "object" && "status" in item) {
		const ticket = item;
		const number = ticket.prUrl?.match(/\/(\d+)\/?$/)?.[1];
		lines.push(line(ticket.id, ticket.status, `paused=${Boolean(ticket.paused)}`, `project=${ticket.projectId ?? "null"}`, ticket.title ? `title=${field(ticket.title)}` : void 0));
		lines.push(line(`PR ${number ? `#${number}` : "null"}`, `prState=${ticket.prState ?? "null"}`, `ciState=${ticket.ciState ?? "null"}`));
		if (ticket.prepareError) lines.push(`prepareError: ${ticket.prepareError}`);
		for (const ask of pendingAsks) lines.push(`pending ask ${ask.id} · ${excerpt(ask.message, 160)}`);
	} else if (item && typeof item === "object" && "resource" in item) {
		const link = item;
		const resource = String(link.resource).replace(/^thread\//, "");
		lines.push(`${link.relation === "context" ? "context" : "source"}=${resource}`);
	}
	for (const entry of followups) {
		if (!entry || typeof entry !== "object") continue;
		const row = entry;
		if (!row.followup) continue;
		lines.push(line(`followup ${row.id ?? "null"}`, `trigger=${row.triggerId ?? "null"}`, `thread=${row.threadId ?? "null"}`, formatFollowup(row.followup), row.message ? `message=${excerpt(row.message, 120)}` : void 0));
	}
	if (nextOffset !== null) lines.push(`next_offset=${nextOffset}`);
	return lines.length ? lines.join("\n") : "items=0";
}
// src/ai/_shared/tools/define.ts
var ToolError = class extends Error {
	code;
	reason;
	next;
	constructor(code, reason, next) {
		super(`${code} · ${reason} · ${next}`);
		this.code = code;
		this.reason = reason;
		this.next = next;
		this.name = "ToolError";
	}
};
const REASONS = [
	[
		/短 ID|未知短 ID/,
		"invalid_reference",
		"使用最近一次工具返回的原始短 ID；有歧义、过期或不可见时重新读取来源。"
	],
	[
		/仅.*可调用|仅.*可派|仅.*可通知|仅.*可以|无权|不属于当前|没有 Supermesh 身份|没有收件箱|不能读取非本任务|不能将群聊|没有.*权限|只能交回|只能属于/,
		"forbidden",
		"确认当前角色与对象归属，由有权限的角色处理；不要换身份或绕过权限。"
	],
	[
		/未启用|已停用|不可用|未配置|未登录|没有.*可用/,
		"unavailable",
		"先由人恢复渠道、项目或服务状态后再试。"
	],
	[
		/已经绑定|已有 pending ask|已有.*订阅|已分诊|不能关联自己|不能摘掉触发来源|已经存在|一个 PR 只能/,
		"conflict",
		"先读取最新状态并处理现有归属或进行中的操作，再决定是否重试。"
	],
	[
		/已结束|已关闭|已 cancelled|已归档/,
		"ended",
		"核对最新状态与结果；不要重复执行副作用。"
	],
	[
		/不存在|找不到|未知/,
		"not_found",
		"核对对象编号或先读取来源；不要猜测 ID。"
	],
	[
		/不能为空|必须|不支持|仅支持|不适用|参数|至少需要|请提供|负数|非负|1–100|1–50|不是这个项目仓库|格式/,
		"invalid_argument",
		"按工具参数说明修正后重试。"
	]
];
function channelNext(error) {
	if ([
		"transport_unknown",
		"delivery_unknown",
		"timeout",
		"interrupted"
	].includes(error.code)) return "结果未知：先核实送达记录或对象状态，不要盲目重发。";
	if (error.retryAfterSeconds !== void 0) return `可重试：等待 ${error.retryAfterSeconds} 秒后重试。`;
	if (error.code === "not_logged_in" || error.code === "channel_disabled") return "需要人在设置页恢复渠道登录或启用渠道后再试。";
	if (error.code === "scope_denied" || error.code === "invalid_resource") return "核对资源地址、权限或参数；无法访问时说明缺少的条件，不要改用其他身份。";
	return "核对渠道状态与参数后再决定是否重试；结果未知时先核实。";
}
function describeError(error) {
	if (error instanceof ToolError) return error.message;
	if (error instanceof ChannelError) {
		const reason = error.hint && error.hint !== error.code ? error.hint : error.code;
		return `${error.code} · ${reason} · ${channelNext(error)}`;
	}
	const message = error instanceof Error ? error.message : String(error);
	if (/^[a-z][a-z0-9_]+$/.test(message)) return `${message} · 操作未完成 · 核对当前状态与参数后再决定是否重试；有副作用的操作先核实结果。`;
	for (const [pattern, code, next] of REASONS) if (pattern.test(message)) return `${code} · ${message} · ${next}`;
	return `tool_failed · ${message} · 先核对状态、参数和权限；副作用结果未知时先核实，不要盲目重发。`;
}
const defineTool = ((options) => {
	const execute = options.execute;
	const wrapped = {
		...options,
		execute: async (args, exec) => {
			try {
				return await execute(args, exec);
			} catch (error) {
				if (error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError")) throw error;
				if (error instanceof Error && error.name === "ChannelNotObserved") throw new Error(`channel_not_observed · ${error.message}`, { cause: error });
				throw new Error(describeError(error), { cause: error });
			}
		}
	};
	return defineTool$1(wrapped);
});
// src/ai/_shared/tools/rows.ts
const fields = /* @__PURE__ */ new Map([
	["threadId", "th"],
	["thread", "th"],
	["triggerId", "tr"],
	["trigger", "tr"],
	["chatId", "r"],
	["messageId", "m"],
	["fromMessageId", "m"],
	["toMessageId", "m"],
	["replyTo", "m"],
	["replyToMessageId", "m"],
	["parentId", "m"],
	["askId", "i"],
	["messages", "i"],
	["projectId", "p"],
	["defaultProjectId", "p"],
	["project", "p"],
	["projects", "p"],
	["notified", "p"],
	["workerId", "s"],
	["sessionId", "s"],
	["supervisorId", "sv"],
	["supervisors", "sv"]
]);
const textFields = /* @__PURE__ */ new Set([
	"text",
	"message",
	"title",
	"reason",
	"answer",
	"description",
	"deliveryError",
	"prepareError",
	"report",
	"recoveryNote"
]);
function shortenValue(refs, value, kind) {
	function visit(item, register, type, key = "", parentId) {
		if (typeof item === "string") {
			if (type) return refs.short(type, item);
			if (key === "url" && (item.startsWith("thread/") || item.startsWith("trigger/"))) return refs.text(item);
			return !register && textFields.has(key) ? refs.text(item) : item;
		}
		if (!item || typeof item !== "object") return item;
		if (Array.isArray(item)) return item.map((child) => visit(child, register, type, key));
		const result = {};
		for (const [name, child] of Object.entries(item)) {
			if (name === "id" && child === parentId) continue;
			if (name === "message" && "origin" in item && item.origin === "channel") {
				result.message = child;
				continue;
			}
			if (name === "url" && "id" in item && (child === `thread/${item.id}` || child === `trigger/${item.id}`)) continue;
			if ((name === "name" || name === "chatTitle") && "chatId" in item && child === item.chatId) {
				result[name] = visit(child, register, "r");
				continue;
			}
			if (name === "refId" && type === "th" && typeof child === "string" && "channelId" in item && typeof item.channelId === "string" && isChatChannelId(item.channelId)) {
				const { scope, chatId } = extractChatScopeAndId(item.channelId, child);
				if (scope === "group") result.roomId = visit(chatId, register, "r");
				continue;
			}
			const relatedId = name === "thread" && "threadId" in item ? item.threadId : name === "project" && "projectId" in item ? item.projectId : void 0;
			result[name] = visit(child, register, name === "id" ? type : fields.get(name), name, relatedId);
		}
		return result;
	}
	visit(value, true, kind);
	return visit(value, false, kind);
}
function shortJson(refs, value, kind) {
	return JSON.stringify(shortenValue(refs, value, kind));
}
function resolveSources(refs, input) {
	return {
		projectId: refs.resolve("p", input.projectId),
		threadIds: input.threadIds.map((id) => refs.resolve("th", id)),
		triggerId: input.triggerId === void 0 ? void 0 : refs.resolve("tr", input.triggerId)
	};
}
const POLL_INTERVAL_MAX = 3600;
function clampInterval(seconds) {
	if (!Number.isFinite(seconds)) return 60;
	return Math.min(POLL_INTERVAL_MAX, Math.max(60, Math.trunc(seconds)));
}
/** 服务端只要求「不早于这个间隔」轮询：比配置短的忽略，长的照办。 */
function pollInterval(configured, requested) {
	return Math.max(clampInterval(configured), clampInterval(requested ?? 60));
}
/** 距离上次采集是否已到点。last 是上次采集开始的毫秒时间戳，0 表示还没采过。 */
function pollDue(last, intervalSeconds, now = Date.now()) {
	return now - last >= intervalSeconds * 1e3;
}
// src/channel/github/response.ts
/** gh 的 --include 输出是 HTTP 头 + 空行 + 正文；304 只有头没有正文。 */
function parseResponse(raw) {
	const text = raw.replaceAll("\r\n", "\n");
	const separator = text.indexOf("\n\n");
	const header = separator < 0 ? text : text.slice(0, separator);
	const body = separator < 0 ? "" : text.slice(separator + 2).trim();
	const status = Number(/^HTTP\/\S+ (\d+)/m.exec(header)?.[1]);
	if (!Number.isSafeInteger(status)) throw new ChannelError("invalid_response");
	const headers = {};
	for (const line of header.split("\n")) {
		const colon = line.indexOf(":");
		if (colon <= 0) continue;
		const name = line.slice(0, colon).trim().toLowerCase();
		if (!/^[\w-]+$/.test(name)) continue;
		headers[name] = line.slice(colon + 1).trim();
	}
	if (!body) return {
		status,
		headers,
		body: null
	};
	try {
		return {
			status,
			headers,
			body: JSON.parse(body)
		};
	} catch {
		throw new ChannelError("invalid_response");
	}
}
// src/channel/github/runner.ts
var GhError = class extends ChannelError {};
var ExecFileGhRunner = class {
	async request(request) {
		if (request.signal?.aborted) throw new GhError("interrupted");
		const token = await channel.resolveCredential("github");
		if (request.signal?.aborted) throw new GhError("interrupted");
		if (!token?.trim()) throw new GhError("not_logged_in");
		const env = await channelProxyEnvironment(new URL(`https://${request.site}`), shell.commandEnvironment());
		for (const key of Object.keys(env)) if ([
			"GH_TOKEN",
			"GITHUB_TOKEN",
			"GH_ENTERPRISE_TOKEN",
			"GITHUB_ENTERPRISE_TOKEN"
		].includes(key.toUpperCase())) delete env[key];
		env.GH_TOKEN = token;
		const args = [
			"api",
			"--hostname",
			request.site,
			"--method",
			request.method,
			"--include",
			request.path
		];
		for (const [key, value] of Object.entries(request.headers ?? {})) args.push("-H", `${key}: ${value}`);
		if (request.body) args.push("--input", "-");
		const location = `${request.method} ${request.path.split("?")[0]}`;
		return new Promise((resolve, reject) => {
			const child = execFile("gh", args, {
				signal: request.signal,
				timeout: 3e4,
				maxBuffer: 16777216,
				env
			}, (error, stdout, stderr) => {
				let parsed;
				try {
					parsed = parseResponse(stdout);
				} catch {}
				if (parsed?.status === 304) {
					resolve(metadata(parsed, true));
					return;
				}
				if (error) {
					const code = error.code;
					const status = parsed?.status;
					const retryAfter = parsed?.headers["retry-after"];
					reject(new GhError(code === "ENOENT" ? "gh_missing" : status === 401 || /gh auth login|not logged/i.test(stderr) ? "not_logged_in" : status === 429 || /rate limit/i.test(stderr) ? "rate_limited" : status === 403 ? "forbidden" : status === 404 ? "not_found" : status !== void 0 && status >= 400 && status < 500 ? "remote_rejected" : code === "ABORT_ERR" ? "interrupted" : "transport_unknown", retryAfter && /^\d+$/.test(retryAfter) ? Number(retryAfter) : void 0, location));
					return;
				}
				if (!parsed) {
					reject(new GhError("invalid_response", void 0, location));
					return;
				}
				resolve(request.withEtag ? metadata(parsed, false) : parsed.body);
			});
			if (request.body) child.stdin.end(JSON.stringify(request.body));
		});
	}
};
function metadata(parsed, notModified) {
	const poll = parsed.headers["x-poll-interval"];
	return {
		body: notModified ? null : parsed.body,
		etag: parsed.headers.etag ?? null,
		pollInterval: poll && /^\d+$/.test(poll) ? Number(poll) : null,
		notModified
	};
}
// src/channel/_shared/mention.ts
const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})/;
const QUOTE_LINE = /^ {0,3}>/;
/**
* 平台不会把围栏代码块、行内代码和引用块里的 @ 解析成 mention，
* 判定点名之前先剥掉这些区域，避免「引用 bot 名字」被当成点名。
*/
function stripCodeAndQuotes(body) {
	const visible = [];
	let close = null;
	for (const line of body.split("\n")) {
		if (close) {
			if (close.test(line)) close = null;
			continue;
		}
		const open = FENCE_OPEN.exec(line);
		if (open) {
			const marker = open[1];
			close = new RegExp(`^ {0,3}${marker[0]}{${marker.length},}\\s*$`);
			continue;
		}
		if (QUOTE_LINE.test(line)) continue;
		visible.push(line);
	}
	return stripInlineCode(visible.join("\n"));
}
function stripInlineCode(text) {
	let visible = "";
	let index = 0;
	while (index < text.length) {
		if (text[index] !== "`") {
			visible += text[index];
			index += 1;
			continue;
		}
		let size = 1;
		while (text[index + size] === "`") size += 1;
		const marker = "`".repeat(size);
		let cursor = index + size;
		let end = -1;
		while (cursor < text.length) {
			const found = text.indexOf(marker, cursor);
			if (found < 0) break;
			cursor = found + size;
			if (text[found - 1] !== "`" && text[cursor] !== "`") {
				end = cursor;
				break;
			}
		}
		if (end < 0) {
			visible += marker;
			index += size;
			continue;
		}
		visible += " ";
		index = end;
	}
	return visible;
}
/** GitHub 的 @ 只要求后面不是用户名字符。 */
function githubMentioned(body, bots) {
	const visible = stripCodeAndQuotes(body);
	return bots.some((bot) => new RegExp(`@${escapeRegex(bot.name)}(?![a-z0-9-])`, "i").test(visible));
}
/** GitLab 的 @ 还要求前面不是用户名字符，避免把邮箱当成点名。 */
function gitlabMentioned(body, bots) {
	const visible = stripCodeAndQuotes(body);
	return bots.some((bot) => new RegExp(`(?:^|[^a-z0-9_@])@${escapeRegex(bot.name)}(?![a-z0-9_.-])`, "i").test(visible));
}
// src/channel/_shared/ci.ts
/** 分支 CI 变更落成 ciWatch、ci 话题与触发；只有订阅了这条话题的票才收到通知。 */
async function notifyBranchCi(input) {
	const { row: watch } = await db.ciWatch.recordRevision({
		id: `${input.channel}:${input.ref}`,
		channelId: input.channel,
		kind: "branch",
		ref: input.ref,
		fingerprint: input.fingerprint,
		head: input.head,
		updatedAt: now()
	});
	if (input.silent && watch.revision === 0) return;
	const threadId = `${input.channel}:${input.ref}`;
	await db.thread.record({
		id: threadId,
		channelId: input.channel,
		refId: input.ref,
		kind: "ci",
		title: input.title,
		url: null,
		projectId: input.projectId,
		triage: "claimed",
		triagedAt: now(),
		createdAt: now(),
		updatedAt: now()
	});
	const triggerId = `${watch.id}:revision:${watch.revision}`;
	const at = now();
	await db.trigger.ingest({
		id: triggerId,
		channelId: input.channel,
		threadId,
		kind: "ci",
		actorName: null,
		human: 0,
		mentioned: 0,
		text: input.message,
		url: input.url,
		at,
		ref: input.head
	});
	await triggerRouting.recordAdmitted(triggerId, "分支 CI 检查结果变化，进入关联工单评估", at);
	const deliveries = [];
	for (const ticketId of await db.ticketThread.listTicketIds(threadId)) {
		const ticket = await db.ticket.findById(ticketId);
		if (!ticket || [
			"done",
			"completed",
			"cancelled"
		].includes(ticket.status)) continue;
		deliveries.push({
			target: ticketTarget(ticket),
			inboxId: `${triggerId}:ticket:${ticketId}`,
			origin: "system",
			kind: "notice",
			title: input.message,
			message: input.message,
			threadId,
			reason: `发给工单 ${ticketId} 的项目编排`
		});
	}
	if (deliveries.length) await triggerRouting.deliver(triggerId, deliveries, void 0, at);
	else await triggerRouting.recordEvaluationSkipped(triggerId, "没有订阅该话题的活工单，仅记录 CI 变化", at);
}
// src/channel/github/service/resource.ts
const resource$1 = defineService({
	of(remoteUrl) {
		if (!remoteUrl) return null;
		const ssh = /^git@github\.com:([\w.-]+\/[\w.-]+?)(?:\.git)?$/i.exec(remoteUrl);
		if (ssh) return ssh[1].toLowerCase();
		try {
			const url = new URL(remoteUrl);
			if (!["https:", "ssh:"].includes(url.protocol) || url.hostname !== "github.com" || url.password || url.search || url.hash || url.port) return null;
			return /^\/([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i.exec(url.pathname)?.[1]?.toLowerCase() ?? null;
		} catch {
			return null;
		}
	},
	/**
	* 仓库改名或转移后，GitHub 对旧全名仍返回 200，只是 full_name 变成新名。
	* 返回新全名，未改名时返回 null；调用方必须跟随，否则采集会在 probe 阶段永久失败。
	*/
	renamed(configured, fullName) {
		const canonical = resource$1.of(`https://github.com/${fullName}`);
		if (!canonical) throw new GhError("invalid_response");
		return canonical === configured ? null : canonical;
	},
	parse(value) {
		const short = /^github:([^/:]+\/[^/:]+):(issue|pull):([1-9]\d*)$/.exec(value);
		if (short) return {
			repository: short[1].toLowerCase(),
			kind: short[2],
			number: Number(short[3])
		};
		let url;
		try {
			url = new URL(value);
		} catch {
			throw new GhError("invalid_resource");
		}
		const match = /^\/([\w.-]+\/[\w.-]+)\/(issues|pull)\/([1-9]\d*)\/?$/i.exec(url.pathname);
		if (url.protocol !== "https:" || url.hostname !== "github.com" || url.username || url.password || url.port || !match) throw new GhError("invalid_resource");
		return {
			repository: match[1].toLowerCase(),
			kind: match[2] === "pull" ? "pull" : "issue",
			number: Number(match[3])
		};
	},
	validate(row, target) {
		const url = resource$1.parse(text(row.html_url));
		if (number(row.number) !== target.number || url.repository !== target.repository || url.kind !== target.kind) throw new GhError("source_repository_mismatch");
	},
	item(row, kind) {
		const replyToId = row.in_reply_to_id;
		const replyTo = kind === "review_comment" && typeof replyToId === "number" && Number.isSafeInteger(replyToId) && replyToId > 0 ? String(replyToId) : void 0;
		return {
			id: identity(row.id),
			kind,
			actor: text(record(row.user).login),
			body: typeof row.body === "string" ? row.body : typeof row.state === "string" ? row.state : "",
			url: text(row.html_url),
			createdAt: timestamp(row.created_at ?? row.submitted_at),
			updatedAt: timestamp(row.updated_at ?? row.submitted_at ?? row.created_at),
			...replyTo ? { replyTo } : {}
		};
	}
});
// src/channel/github/service/ci.ts
const ci$1 = defineService({
	async snapshot(remote, root, head, signal) {
		const previous = await courier.state("github", root.slice(6), `ci_runs:${head}`);
		const checks = /* @__PURE__ */ new Map();
		const statuses = /* @__PURE__ */ new Map();
		const acceptCheck = (check) => {
			if (check.head_sha !== head) return;
			const key = `${identity(record(check.app).id)}:${text(check.name)}`;
			const prior = checks.get(key);
			if (!prior || number(check.id) > number(prior.id) || check.id === prior.id && !(prior.status === "completed" && check.status !== "completed") && timestamp(check.completed_at ?? check.started_at ?? check.created_at) >= timestamp(prior.completed_at ?? prior.started_at ?? prior.created_at)) checks.set(key, check);
		};
		const acceptStatus = (status) => {
			const key = text(status.context);
			const prior = statuses.get(key);
			if (!prior || timestamp(status.updated_at ?? status.created_at) > timestamp(prior.updated_at ?? prior.created_at) || timestamp(status.updated_at ?? status.created_at) === timestamp(prior.updated_at ?? prior.created_at) && number(status.id) > number(prior.id)) statuses.set(key, status);
		};
		for (const check of previous?.checks ?? []) acceptCheck(check);
		for (const status of previous?.statuses ?? []) acceptStatus(status);
		for (const kind of ["check-runs", "status"]) for (let page = 1;; page++) {
			const response = record(await remote.request(`${root}/commits/${encodeURIComponent(head)}/${kind}?per_page=100&page=${page}`, signal));
			if (kind === "status" && response.sha !== head) throw new GhError("ci_head_mismatch");
			const rows = array(response[kind === "check-runs" ? "check_runs" : "statuses"]).map(record);
			for (const row of rows) (kind === "check-runs" ? acceptCheck : acceptStatus)(row);
			if (rows.length < 100) break;
		}
		const states = [...checks.values()].map((check) => check.status === "in_progress" ? "running" : check.status !== "completed" ? "pending" : [
			"success",
			"neutral",
			"skipped"
		].includes(String(check.conclusion)) ? "passing" : "failing");
		states.push(...[...statuses.values()].map((status) => status.state === "success" ? "passing" : status.state === "pending" ? "pending" : "failing"));
		const result = {
			state: states.includes("failing") ? "failing" : states.includes("running") ? "running" : !states.length || states.includes("pending") ? "pending" : "passing",
			checks: [...checks.values()],
			statuses: [...statuses.values()]
		};
		await courier.record("github", root.slice(6), `ci_runs:${head}`, result);
		return result;
	},
	async branch(remote, projectId, branch, signal) {
		const project = await remote.project(projectId);
		const repository = resource$1.of(project.remoteUrl);
		if (!await observed(projectId, repository, branch)) return;
		await remote.probe(projectId, signal);
		const commit = record(await remote.request(`repos/${repository}/commits/${encodeURIComponent(branch)}`, signal));
		const head = text(commit.sha);
		const snapshot = await ci$1.snapshot(remote, `repos/${repository}`, head, signal);
		const failing = snapshot.checks.filter((check) => check.status === "completed" && ![
			"success",
			"neutral",
			"skipped"
		].includes(String(check.conclusion))).map((check) => text(check.name));
		failing.push(...snapshot.statuses.filter((status) => !["success", "pending"].includes(String(status.state))).map((status) => text(status.context)));
		await notifyBranchCi({
			channel: "github",
			projectId,
			ref: `${repository}:branch:${branch}`,
			fingerprint: digest({
				state: snapshot.state,
				failing: failing.sort()
			}),
			head,
			title: `CI ${branch}`,
			message: `${branch} CI ${snapshot.state}${failing.length ? `: ${failing.join(", ")}` : ""}`,
			url: `https://github.com/${repository}/commit/${head}`,
			silent: !failing.length
		});
	}
});
/**
* 分支 CI 只有挂了活票才有消费方：没人订阅时不再每轮为它花 5 个请求。
* 每个分支第一次观察时仍会跑一次，把话题和 ciWatch 基线落下来，之后订阅了才会继续轮询。
*/
async function observed(projectId, repository, branch) {
	const ref = `${repository}:branch:${branch}`;
	const threadId = `github:${ref}`;
	if ((await db.ticketThread.listFollowers(threadId)).some((follower) => ![
		"done",
		"completed",
		"cancelled"
	].includes(follower.status))) return true;
	const known = await db.ciWatch.findTarget("github", "branch", ref);
	const thread = await db.thread.findById(threadId);
	if (known && thread) return false;
	if (!thread) {
		const at = now();
		await db.thread.record({
			id: threadId,
			channelId: "github",
			refId: ref,
			kind: "ci",
			title: `CI ${branch}`,
			url: null,
			projectId,
			triage: "claimed",
			triagedAt: at,
			createdAt: at,
			updatedAt: at
		});
	}
	return !known;
}
// src/channel/github/service/binding.ts
const binding$1 = defineService({ of(channel) {
	return {
		delivery: {
			channel: "github",
			detail: false,
			parse: async (value) => resource$1.parse(value),
			scope: (target) => target.repository,
			projectFor: (target) => channel.projectForRepository(target.repository),
			probe: (projectId, signal) => channel.probe(projectId, signal),
			comments: (target, signal) => channel.pages(`repos/${target.repository}/issues/${target.number}/comments`, signal),
			authorId: (row) => record(row.user).id != null ? identity(record(row.user).id) : null,
			body: (row) => typeof row.body === "string" ? row.body : "",
			post: async (target, body, signal) => record(await channel.request(`repos/${target.repository}/issues/${target.number}/comments`, signal, "POST", { body })),
			commentUrl: (row, target) => {
				const url = text(row.html_url);
				const remote = resource$1.parse(url);
				if (remote.repository !== target.repository || remote.number !== target.number) throw new GhError("managed_comment_mismatch");
				return url;
			},
			skipReasons: []
		},
		collector: {
			channel: "github",
			detail: false,
			status: true,
			scope: async (project) => resource$1.of(project.remoteUrl),
			project: (projectId) => channel.project(projectId),
			probe: (projectId, signal) => channel.probe(projectId, signal),
			collect: (context, signal) => channel.collectProject(context, signal),
			collectBranch: (projectId, branch, signal) => ci$1.branch(channel, projectId, branch, signal),
			onFailure: (project, reason) => console.error(`[github:collect] ${project.name} ${project.remoteUrl} -> ${reason}`)
		},
		ingestor: {
			channel: "github",
			bots: async () => (await db.channelAccount.findByChannel("github")).filter((account) => account.role === "bot"),
			actor: (row) => text(record(row.user).login),
			human: (row, bots) => {
				const author = record(row.user);
				const name = text(author.login);
				return author.type !== "Bot" && !name.endsWith("[bot]") && !bots.some((bot) => bot.name.toLowerCase() === name.toLowerCase());
			},
			body: (row) => typeof row.body === "string" ? row.body : typeof row.state === "string" ? row.state : "",
			url: (row) => text(row.html_url),
			ref: (row) => row.head ? text(record(row.head).ref) : null,
			at: (row, kind) => kind === "close" ? timestamp(row.closed_at ?? row.updated_at ?? row.created_at) : timestamp(row.created_at ?? row.submitted_at),
			createdAt: (row) => timestamp(row.created_at ?? row.submitted_at),
			mentioned: githubMentioned,
			onSubscribedTicket: async (ticket) => {
				if (ticket.status !== "review" || ticket.paused) return;
				const decision = await authorization.recheck(ticket.id);
				if (!decision.allowed) {
					await authorization.notifyDenied(ticket.id, decision);
					return;
				}
				await db.worker.queue(ticket.id, ticket.projectId, void 0, false, "human").catch(() => void 0);
			}
		},
		answerer: {
			channel: "github",
			admin: async (row) => {
				const author = record(row.user);
				const login = text(author.login);
				const accounts = await db.channelAccount.findByChannel("github");
				if (author.type !== "User" || login.endsWith("[bot]") || accounts.some((account) => account.role === "bot" && account.name.toLowerCase() === login.toLowerCase())) return false;
				return administrator.isAdministrator("github", login);
			},
			scope: async (thread) => resource$1.parse(thread.url).repository
		}
	};
} });
// src/channel/github/service/pull.ts
const pull = defineService({
	async collect(remote, projectId, threadId, signal) {
		return singlet.immediate(`github:exclusive:pull:${threadId}`, async () => {
			const project = await remote.project(projectId);
			await remote.probe(projectId, signal);
			const thread = await db.thread.findById(threadId);
			if (!thread?.url || thread.kind !== "pull") throw new GhError("invalid_pull_request");
			const target = resource$1.parse(thread.url);
			if (target.repository !== resource$1.of(project.remoteUrl)) throw new GhError("source_repository_mismatch");
			const root = `repos/${target.repository}`;
			const detail = record(await remote.request(`${root}/pulls/${target.number}`, signal));
			resource$1.validate(detail, target);
			const head = text(record(detail.head).sha);
			const base = record(detail.base);
			if (text(record(base.repo).full_name).toLowerCase() !== target.repository) throw new GhError("pull_request_mismatch");
			const state = detail.merged === true ? "merged" : detail.state === "open" ? "open" : detail.state === "closed" ? "closed" : null;
			if (!state) throw new GhError("invalid_response");
			const previous = await courier.state("github", target.repository, `pr_fact:${target.number}`);
			const updatedAt = timestamp(detail.updated_at);
			if (previous && (previous.updatedAt > updatedAt || previous.state === "merged" && state !== "merged")) return {
				ok: false,
				reason: "stale_pr_snapshot"
			};
			let ciState = previous?.head === head ? previous.ciState : "pending";
			let ciError;
			let ciLocation;
			let snapshot;
			try {
				snapshot = await ci$1.snapshot(remote, root, head, signal);
				ciState = snapshot.state;
			} catch (error) {
				if (signal?.aborted) throw error;
				ciError = courier.failure(error, false);
				ciLocation = `pull:${target.number}:ci`;
			}
			const fact = {
				head,
				base: text(base.ref),
				state,
				ciState,
				collectedAt: now(),
				updatedAt,
				ciError,
				url: text(detail.html_url)
			};
			await courier.record("github", target.repository, `pr_fact:${target.number}`, fact);
			if (typeof detail.title === "string" && detail.title && thread.title !== detail.title) await db.thread.setTitle(thread.id, detail.title);
			for (const ticket of await db.ticket.listByPullRequest(projectId, thread.url)) {
				await db.ticketThread.link(ticket.id, thread.id, now());
				await db.ticket.setPullRequest(ticket.id, thread.url, state, ciState);
			}
			const subscriptions = await db.ticketThread.listTicketIds(thread.id);
			for (const ticketId of subscriptions) {
				const ticket = await db.ticket.findById(ticketId);
				if (ticket?.projectId === projectId && ticket.prUrl === thread.url) await db.ticket.setPullRequest(ticketId, thread.url, state, ciState);
			}
			if (state === "merged" || state === "closed") await pull.closed(remote, projectId, thread, state, detail.merged === true ? timestamp(detail.merged_at ?? detail.closed_at ?? detail.updated_at) : timestamp(detail.closed_at ?? detail.updated_at));
			const fingerprint = digest({
				head,
				state,
				ciState,
				ciError,
				checks: snapshot?.checks,
				statuses: snapshot?.statuses
			});
			const ref = `${target.repository}:${target.number}`;
			const { row: watch } = await db.ciWatch.recordRevision({
				id: `github:pull:${ref}`,
				channelId: "github",
				kind: "pull",
				ref,
				fingerprint,
				head,
				updatedAt: now()
			});
			const triggerId = `${watch.id}:revision:${watch.revision}`;
			const message = `PR #${target.number}: ${state}, CI ${ciState}${ciError ? ` (${ciError})` : ""}`;
			const at = now();
			let created = false;
			if (!await db.trigger.exists(triggerId)) {
				await db.trigger.ingest({
					id: triggerId,
					channelId: "github",
					threadId,
					kind: "ci",
					actorName: null,
					human: 0,
					mentioned: 0,
					text: message,
					url: thread.url,
					at,
					ref: head
				});
				await triggerRouting.recordAdmitted(triggerId, "PR 检查状态变化，进入关联工单评估", at);
				created = true;
			}
			const deliveries = [];
			for (const ticketId of subscriptions) {
				const ticket = await db.ticket.findById(ticketId);
				if (ticket?.projectId === projectId && ![
					"done",
					"completed",
					"cancelled"
				].includes(ticket.status)) deliveries.push({
					target: ticketTarget(ticket),
					inboxId: `${triggerId}:ticket:${ticketId}`,
					origin: "system",
					kind: "notice",
					title: message,
					message,
					threadId,
					reason: `发给工单 ${ticketId} 的项目编排`
				});
			}
			if (deliveries.length) await triggerRouting.deliver(triggerId, deliveries, void 0, at);
			else if (created) await triggerRouting.recordEvaluationSkipped(triggerId, "没有可接收该 CI 变化的工单", at);
			return {
				ok: !ciError,
				...ciError ? {
					reason: ciError,
					location: ciLocation
				} : {}
			};
		});
	},
	async closed(remote, projectId, thread, outcome, at) {
		await closeThread({
			channel: "github",
			projectId,
			thread,
			outcome,
			at,
			closeIssue: async (url) => {
				const target = resource$1.parse(url);
				if (target.kind !== "issue") return;
				await remote.request(`repos/${target.repository}/issues/${target.number}`, void 0, "PATCH", { state: "closed" });
			}
		});
	}
});
// src/channel/github/channel.ts
/** 身份与仓库校验按项目缓存：闲置项目每轮为它重复花 2 个请求。 */
const PROBE_TTL_MS = 6e5;
/** GitHub 的 x-poll-interval 只在 notifications 响应里，低频刷新即可。 */
const SERVER_POLL_TTL_MS = 3e5;
var GitHubChannel = class {
	runner;
	delivery;
	collector;
	ingestor;
	answerer;
	probes = /* @__PURE__ */ new Map();
	serverPoll = null;
	constructor(runner = new ExecFileGhRunner()) {
		this.runner = runner;
		const ports = binding$1.of(this);
		this.delivery = ports.delivery;
		this.collector = ports.collector;
		this.ingestor = ports.ingestor;
		this.answerer = ports.answerer;
	}
	async request(path, signal, method = "GET", body, headers) {
		signal?.throwIfAborted();
		return this.runner.request({
			site: "github.com",
			path,
			method,
			body,
			headers,
			signal
		});
	}
	/** 读一次响应头：仓库级流要 ETag，通知接口要 x-poll-interval。 */
	async requestValue(path, signal, headers) {
		const value = await this.runner.request({
			site: "github.com",
			method: "GET",
			path,
			headers,
			signal,
			withEtag: true
		});
		if (!value || typeof value !== "object") throw new GhError("invalid_response");
		return value;
	}
	/**
	* GitHub 通过 notifications 的 x-poll-interval 要求不早于某个间隔轮询。
	* 我们只取这个头，不消费通知内容；失败时退回配置间隔，并按 TTL 缓存，避免每轮重试。
	*/
	async pollInterval(signal) {
		if (this.serverPoll && Date.now() - this.serverPoll.at < SERVER_POLL_TTL_MS) return this.serverPoll.seconds;
		try {
			const value = await this.requestValue("notifications?per_page=1", signal);
			this.serverPoll = {
				at: Date.now(),
				seconds: value.pollInterval ?? 60
			};
		} catch (error) {
			if (signal?.aborted) throw error;
			this.serverPoll = {
				at: Date.now(),
				seconds: 60
			};
		}
		return this.serverPoll.seconds;
	}
	/** 最近一次读到的服务端间隔，不发请求；调度器先用它判断是否到点。 */
	pollIntervalSeconds() {
		return this.serverPoll?.seconds ?? 60;
	}
	async project(projectId) {
		const project = await db.project.findById(projectId);
		if (!project || !resource$1.of(project.remoteUrl)) throw new GhError("unknown_repository");
		if (!project.enabled) throw new GhError("project_disabled");
		return project;
	}
	/** 仓库唯一对应一个启用项目时返回它；没有项目或不止一个都不猜。 */
	async bindingProject(repository) {
		const projects = (await db.project.listAll()).filter((project) => project.enabled && resource$1.of(project.remoteUrl) === repository);
		return projects.length === 1 ? projects[0].id : null;
	}
	async projectForRepository(repository) {
		const match = async (name) => (await db.project.listAll()).filter((project) => project.enabled && resource$1.of(project.remoteUrl) === name);
		let projects = await match(repository);
		if (!projects.length) {
			const canonical = await this.canonicalRepository(repository);
			if (canonical) projects = await match(canonical);
		}
		if (projects.length !== 1) throw new GhError(projects.length ? "ambiguous_repository" : "unknown_repository");
		return projects[0];
	}
	async canonicalRepository(repository) {
		try {
			const remote = record(await this.request(`repos/${repository}`));
			return resource$1.renamed(repository, text(remote.full_name));
		} catch {
			return null;
		}
	}
	async probe(projectId, signal) {
		const cached = this.probes.get(projectId);
		if (cached && Date.now() - cached.at < PROBE_TTL_MS) return cached.identity;
		const identity = this.verify(projectId, signal);
		const entry = {
			at: Date.now(),
			identity
		};
		this.probes.set(projectId, entry);
		identity.catch(() => {
			if (this.probes.get(projectId) === entry) this.probes.delete(projectId);
		});
		return identity;
	}
	async verify(projectId, signal) {
		const project = await this.project(projectId);
		if (!(await db.channel.findById("github"))?.enabled) throw new GhError("channel_disabled");
		const bots = (await db.channelAccount.findByRole("github", "bot")).filter((account) => account.status === "online");
		const account = record(await this.request("user", signal));
		const providerId = identity(account.id);
		const login = text(account.login);
		if (!bots.some((bot) => bot.name.toLowerCase() === login.toLowerCase())) throw new GhError("account_mismatch");
		const repository = resource$1.of(project.remoteUrl);
		const remote = record(await this.request(`repos/${repository}`, signal));
		const canonical = resource$1.renamed(repository, text(remote.full_name)) ?? repository;
		if (canonical !== repository) {
			await db.project.setRemoteUrl(project.id, `https://github.com/${canonical}`, now());
			await db.sourceState.renameScope("github", repository, canonical, now());
			await courier.record("github", canonical, "repository_renamed", {
				from: repository,
				to: canonical
			});
		}
		const result = {
			providerId,
			login,
			repositoryId: identity(remote.id),
			defaultBranch: typeof remote.default_branch === "string" ? remote.default_branch : null
		};
		const previous = await courier.state("github", canonical, "verified_environment");
		if (previous && (previous.providerId !== providerId || previous.repositoryId !== result.repositoryId)) throw new GhError("environment_identity_changed");
		await courier.record("github", canonical, "verified_environment", result);
		return result;
	}
	async pages(path, signal) {
		return (await courier.pages(async (page) => ({ rows: array(await this.request(`${path + (path.includes("?") ? "&" : "?")}per_page=100&page=${page}`, signal)).map(record) }))).rows;
	}
	async read(value, offset = 0, limit = 50, signal) {
		const target = resource$1.parse(value);
		const project = await this.projectForRepository(target.repository);
		await this.probe(project.id, signal);
		const root = `repos/${target.repository}`;
		const main = record(await this.request(root + (target.kind === "pull" ? "/pulls/" : "/issues/") + target.number, signal));
		resource$1.validate(main, target);
		const items = [resource$1.item(main, target.kind)];
		for (const row of await this.pages(`${root}/issues/${target.number}/comments`, signal)) items.push(resource$1.item(row, "comment"));
		if (target.kind === "pull") {
			for (const row of await this.pages(`${root}/pulls/${target.number}/reviews`, signal)) items.push(resource$1.item(row, "review"));
			for (const row of await this.pages(`${root}/pulls/${target.number}/comments`, signal)) items.push(resource$1.item(row, "review_comment"));
		}
		items.splice(1, items.length - 1, ...items.slice(1).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)));
		return {
			...courier.page(items, offset, limit),
			next_resource: null
		};
	}
	async normalize(value) {
		const target = resource$1.parse(value);
		return `https://github.com/${target.repository}/${target.kind === "pull" ? "pull" : "issues"}/${target.number}`;
	}
	async readable(value) {
		try {
			await this.normalize(value);
			return true;
		} catch {
			return false;
		}
	}
	async harvest(signal) {
		return courier.harvest(this.collector, signal);
	}
	async collect(projectId, branch, signal) {
		return courier.collect(this.collector, projectId, branch, signal);
	}
	async collectProject(context, signal) {
		const repo = context.scope;
		const { attempt, fail, baseline, environment } = context;
		const owner = await this.bindingProject(repo);
		if (owner) await bindThreads({
			channel: "github",
			refPrefix: `${repo}:`,
			projectId: owner
		});
		await attempt("topics", () => this.stream(repo, "topics", `repos/${repo}/issues?state=all&sort=updated&direction=asc`, baseline, async (row) => {
			const target = {
				repository: repo,
				number: number(row.number),
				kind: row.pull_request ? "pull" : "issue"
			};
			resource$1.validate(row, target);
			const thread = await this.ensureThread(target, row, owner);
			const kind = target.kind === "issue" && row.state === "closed" ? "close" : "open";
			await courier.ingest(this.ingestor, thread, row, kind, baseline, kind);
			if (target.kind === "pull") await this.collectPullRequest(context.projectId, thread.id, target.number, signal);
		}, signal));
		await attempt("comments", () => this.stream(repo, "comments", `repos/${repo}/issues/comments?sort=updated&direction=asc`, baseline, async (row) => {
			const match = /^https:\/\/api\.github\.com\/repos\/([^/]+\/[^/]+)\/issues\/(\d+)$/.exec(text(row.issue_url));
			if (!match || match[1].toLowerCase() !== repo) throw new GhError("source_repository_mismatch");
			const thread = await db.thread.findByRef("github", `${repo}:${match[2]}`);
			if (thread) {
				await courier.answers(this.answerer, thread, row, environment, "comment");
				await courier.ingest(this.ingestor, thread, row, "comment", baseline, "comment");
			}
		}, signal));
		for (const thread of await db.thread.listByChannel("github")) {
			if (thread.kind !== "pull" || !thread.url) continue;
			const ticketIds = await db.ticketThread.listTicketIds(thread.id);
			if (!ticketIds.length) continue;
			if (!await courier.polled(ticketIds, thread.updatedAt)) continue;
			if ((await Promise.all(ticketIds.map((id) => db.ticket.findById(id)))).every((ticket) => !!ticket && [
				"done",
				"completed",
				"cancelled"
			].includes(ticket.status) && !!ticket.prState && ["merged", "closed"].includes(ticket.prState))) continue;
			let target;
			try {
				target = resource$1.parse(thread.url);
			} catch (error) {
				fail(error, "pull");
				continue;
			}
			if (target.repository !== repo) continue;
			await attempt(`pull:${target.number}`, async () => {
				const root = `repos/${repo}/pulls/${target.number}`;
				for (const [path, kind] of [["reviews", "review"], ["comments", "review_comment"]]) await attempt(`pull:${target.number}:${path}`, async () => {
					await this.stream(repo, `pull:${target.number}:${path}`, `${root}/${path}?sort=updated&direction=asc`, baseline, async (row) => {
						await courier.answers(this.answerer, thread, row, environment, kind);
						await courier.ingest(this.ingestor, thread, row, "comment", baseline, kind);
					}, signal);
				});
				await this.collectPullRequest(context.projectId, thread.id, target.number, signal);
			});
		}
		if (environment.defaultBranch) await attempt("ci", () => ci$1.branch(this, context.projectId, environment.defaultBranch, signal));
	}
	async stream(repository, name, path, baseline, accept, signal) {
		await courier.stream({
			channel: "github",
			scope: repository,
			name,
			initial: { since: baseline },
			read: async (cursor) => {
				const conditional = cursor.etag && cursor.etagSince === cursor.since ? { "If-None-Match": cursor.etag } : void 0;
				const value = await this.requestValue(`${path}&since=${encodeURIComponent(cursor.since)}&per_page=100`, signal, conditional);
				if (value.notModified) return {
					rows: [],
					notModified: true,
					etag: cursor.etag ?? value.etag
				};
				return {
					rows: array(value.body).map(record),
					notModified: false,
					etag: value.etag
				};
			},
			advance: (cursor, rows) => {
				const newest = Math.max(...rows.map((row) => Date.parse(timestamp(row.updated_at ?? row.submitted_at ?? row.created_at))).filter(Number.isFinite));
				const moved = Number.isFinite(newest) ? (/* @__PURE__ */ new Date(newest - 5e3)).toISOString() : cursor.since;
				return {
					since: moved > cursor.since ? moved : cursor.since,
					etagSince: cursor.since
				};
			},
			accept,
			signal
		});
	}
	async ensureThread(target, row, projectId) {
		return recordThread({
			channel: "github",
			refId: `${target.repository}:${target.number}`,
			kind: target.kind,
			title: text(row.title),
			url: text(row.html_url),
			createdAt: timestamp(row.created_at),
			updatedAt: timestamp(row.updated_at),
			projectId
		});
	}
	async collectPullRequest(projectId, threadId, number, signal) {
		try {
			const result = await pull.collect(this, projectId, threadId, signal);
			if (!result.ok) throw new GhError(result.reason, void 0, result.location ?? `pull:${number}`);
		} catch (error) {
			if (error instanceof ChannelError && !error.location) error.location = `pull:${number}`;
			throw error;
		}
	}
	async publish(inboxId, signal) {
		return courier.publish(this.delivery, inboxId, signal);
	}
	async flush(signal) {
		return courier.flush(this.delivery, signal);
	}
};
const github = new GitHubChannel();
// src/channel/gitlab/runner.ts
var GitLabError = class extends ChannelError {};
var FetchGitLabRunner = class {
	async request(request) {
		if (request.signal?.aborted) throw new GitLabError("interrupted");
		const configured = await channel.connection("gitlab");
		if (!configured?.enabled) throw new GitLabError("channel_disabled");
		const site = gitlabSite(configured.host);
		if (request.site !== site || !/^(?:user$|projects(?:\/|$))/.test(request.path) || request.path.includes("\\") || request.path.includes("#") || /[\r\n]/.test(request.path)) throw new GitLabError("scope_denied");
		const url = new URL(`${site}/api/v4/${request.path}`);
		if (url.origin !== site || !url.pathname.startsWith("/api/v4/")) throw new GitLabError("scope_denied");
		const token = configured.token;
		if (!token?.trim()) throw new GitLabError("not_logged_in");
		if (request.signal?.aborted) throw new GitLabError("interrupted");
		const env = await channelProxyEnvironment(url, process.env);
		const dispatcher = await createRouteDispatcher({ get: (name) => env[name] === void 0 ? void 0 : { value: env[name] } }, { allowH2: false });
		try {
			let response;
			try {
				response = await fetch(url.href, {
					dispatcher,
					method: request.method,
					headers: {
						"private-token": token,
						"accept": "application/json",
						...request.body ? { "content-type": "application/json" } : {},
						...request.headers
					},
					...request.body ? { body: JSON.stringify(request.body) } : {},
					redirect: "follow",
					signal: request.signal ? AbortSignal.any([request.signal, AbortSignal.timeout(3e4)]) : AbortSignal.timeout(3e4)
				});
			} catch (error) {
				const cause = error.cause;
				const detail = [
					error instanceof Error ? error.message : String(error),
					cause?.message,
					cause?.code
				].filter(Boolean).join(" / ");
				throw new GitLabError(request.signal?.aborted ? "interrupted" : `transport_unknown: ${detail.slice(0, 200)}`);
			}
			if (response.status === 304) {
				await response.body?.cancel();
				return {
					body: null,
					etag: response.headers.get("etag") ?? null,
					notModified: true
				};
			}
			if (!response.ok) {
				await response.body?.cancel();
				const retry = response.headers.get("retry-after");
				const retryAfter = retry && /^\d+$/.test(retry) ? Number(retry) : retry ? Math.max(0, Math.ceil((Date.parse(retry) - Date.now()) / 1e3)) : void 0;
				throw new GitLabError(response.status === 401 ? "not_logged_in" : response.status === 429 ? "rate_limited" : response.status === 403 ? "forbidden" : response.status === 404 ? "not_found" : response.status >= 400 && response.status < 500 ? "remote_rejected" : "transport_unknown", Number.isFinite(retryAfter) ? retryAfter : void 0);
			}
			let body;
			try {
				body = await response.json();
			} catch {
				throw new GitLabError("invalid_response");
			}
			return request.withEtag ? {
				body,
				etag: response.headers.get("etag") ?? null
			} : body;
		} finally {
			await dispatcher.close();
		}
	}
};
function gitlabSite(host) {
	let url;
	try {
		url = new URL(host ?? "https://gitlab.com");
	} catch {
		throw new GitLabError("invalid_channel_host");
	}
	if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.pathname !== "/" || url.search || url.hash) throw new GitLabError("invalid_channel_host");
	return url.origin;
}
// src/channel/gitlab/service/hosts.ts
const STATE = "web_hosts";
let stored = null;
let loading;
/**
* 自建 GitLab 常把 API 放在 IP、`external_url` 用域名，API 返回的 `web_url` 因此与配置的站点不同源。
* 这里保存从已认证 API 学到的网页 host，让同一实例的两种形态都能解析。
*/
const hosts = defineService({
	ready() {
		loading ??= load();
		return loading;
	},
	allowed(site) {
		const configured = new URL(gitlabSite(site));
		const aliases = stored?.site === configured.origin ? stored.hosts : [];
		return [.../* @__PURE__ */ new Set([configured.host, ...aliases])];
	},
	async learn(site, webUrl) {
		const configured = new URL(gitlabSite(site));
		let host;
		try {
			host = new URL(webUrl).host;
		} catch {
			return;
		}
		const aliases = stored?.site === configured.origin ? stored.hosts : [];
		if (!host || host === configured.host || aliases.includes(host)) return;
		const next = {
			site: configured.origin,
			hosts: [...aliases, host]
		};
		stored = next;
		await db.sourceState.set("gitlab", STATE, JSON.stringify(next), (/* @__PURE__ */ new Date()).toISOString());
	}
});
async function load() {
	const row = await db.sourceState.find("gitlab", STATE);
	if (!row) return;
	try {
		const value = JSON.parse(row.value);
		if (value && typeof value === "object" && !Array.isArray(value) && "site" in value && "hosts" in value && typeof value.site === "string" && Array.isArray(value.hosts)) stored = {
			site: value.site,
			hosts: value.hosts.filter((host) => typeof host === "string")
		};
	} catch {}
}
// src/channel/gitlab/service/resource.ts
const resource = defineService({
	remote(remoteUrl, host) {
		if (!remoteUrl) return null;
		const site = gitlabSite(host);
		const allowed = hosts.allowed(site);
		const scp = /^git@([^/:]+):(.+)$/.exec(remoteUrl);
		if (scp) {
			if (!allowed.some((entry) => hostnameOf(entry) === scp[1].toLowerCase())) return null;
			const repository = resource.path(scp[2].replace(/\.git$/, ""));
			return repository ? {
				site,
				repository
			} : null;
		}
		try {
			const url = new URL(remoteUrl);
			if (![
				"http:",
				"https:",
				"ssh:"
			].includes(url.protocol) || !allowed.includes(url.host) || url.password || url.search || url.hash) return null;
			if (url.protocol === "ssh:" ? url.username !== "git" : Boolean(url.username)) return null;
			const repository = resource.path(url.pathname.replace(/^\//, "").replace(/\/$/, "").replace(/\.git$/, ""));
			return repository ? {
				site,
				repository
			} : null;
		} catch {
			return null;
		}
	},
	path(value) {
		const segments = value.split("/");
		return segments.length >= 2 && segments.every((segment) => /^\w[\w.-]*$/.test(segment) && segment !== "." && segment !== "..") ? value : null;
	},
	parse(value, site) {
		const short = /^gitlab:([^:]+):(issue|pull|mr):([1-9]\d*)$/.exec(value);
		if (short) {
			const repository = resource.path(short[1]);
			const number = Number(short[3]);
			if (repository && Number.isSafeInteger(number)) return {
				site,
				repository,
				kind: short[2] === "issue" ? "issue" : "pull",
				number
			};
			throw new GitLabError("invalid_resource");
		}
		let url;
		try {
			url = new URL(value.startsWith("gitlab/") ? `${site}/${value.slice(7)}` : value);
		} catch {
			throw new GitLabError("invalid_resource");
		}
		const match = /^\/(.+?)(?:\/-\/(issues|work_items|merge_requests)|\/(issues|merge_requests))\/([1-9]\d*)\/?$/.exec(url.pathname);
		const repository = match && resource.path(match[1]);
		const number = Number(match?.[4]);
		if (!["http:", "https:"].includes(url.protocol) || !hosts.allowed(site).includes(url.host) || url.username || url.password || url.search || url.hash && !/^#note_[1-9]\d*$/.test(url.hash) || !repository || !Number.isSafeInteger(number)) throw new GitLabError("invalid_resource");
		return {
			site,
			repository,
			kind: (match[2] ?? match[3]) === "merge_requests" ? "pull" : "issue",
			number
		};
	},
	source(target) {
		return `${target.site}/${target.repository}`;
	},
	url(target) {
		return `${resource.source(target)}/${target.kind === "issue" ? "issues" : "merge_requests"}/${target.number}`;
	},
	apiRoot(target) {
		return `projects/${encodeURIComponent(target.repository)}/${target.kind === "issue" ? "issues" : "merge_requests"}/${target.number}`;
	},
	validateTopic(row, target) {
		const remote = resource.parse(text(row.web_url), target.site);
		if (number(row.iid) !== target.number || resource.url(remote) !== resource.url(target)) throw new GitLabError("source_repository_mismatch");
	},
	validateNote(row, target) {
		identity(row.id);
		if (row.noteable_iid !== void 0 && number(row.noteable_iid) !== target.number) throw new GitLabError("source_repository_mismatch");
		if (row.noteable_type !== void 0 && row.noteable_type !== (target.kind === "issue" ? "Issue" : "MergeRequest")) throw new GitLabError("source_repository_mismatch");
		if (row.web_url !== void 0 && resource.url(resource.parse(text(row.web_url), target.site)) !== resource.url(target)) throw new GitLabError("source_repository_mismatch");
	},
	item(row, kind, target) {
		if (kind === "comment") resource.validateNote(row, target);
		return {
			id: identity(row.id),
			kind,
			actor: text(record(row.author).username),
			body: typeof row.body === "string" ? row.body : typeof row.description === "string" ? row.description : typeof row.state === "string" ? row.state : "",
			url: kind === "comment" ? `${resource.url(target)}#note_${identity(row.id)}` : text(row.web_url),
			createdAt: timestamp(row.created_at),
			updatedAt: timestamp(row.updated_at ?? row.created_at)
		};
	}
});
function hostnameOf(host) {
	try {
		return new URL(`http://${host}`).hostname;
	} catch {
		return host;
	}
}
// src/channel/gitlab/service/ci.ts
const ci = defineService({
	async branch(remote, projectId, branch, signal) {
		const project = await remote.project(projectId);
		const site = await remote.site();
		const target = resource.remote(project.remoteUrl, site);
		if (!target) return;
		const path = `projects/${encodeURIComponent(target.repository)}/pipelines?ref=${encodeURIComponent(branch)}&per_page=1`;
		const latest = array(await remote.request(site, path, signal)).map(record)[0];
		if (!latest) return;
		const state = text(latest.status);
		const head = text(latest.sha);
		await notifyBranchCi({
			channel: "gitlab",
			projectId,
			ref: `${target.repository}:branch:${branch}`,
			fingerprint: digest({
				state,
				head
			}),
			head,
			title: `CI ${branch}`,
			message: `${branch} CI ${state}`,
			url: text(latest.web_url),
			silent: [
				"success",
				"skipped",
				"manual"
			].includes(state)
		});
	},
	async activeBranches(remote, site, repository, signal) {
		const path = `projects/${encodeURIComponent(repository)}/merge_requests?state=opened&per_page=100`;
		const rows = array(await remote.request(site, path, signal)).map(record);
		return [...new Set(rows.map((row) => text(row.source_branch)).filter(Boolean))];
	},
	async defaultBranch(remote, site, repository, signal) {
		const row = record(await remote.request(site, `projects/${encodeURIComponent(repository)}`, signal));
		return (typeof row.default_branch === "string" ? row.default_branch.trim() : "") || null;
	}
});
// src/channel/gitlab/service/binding.ts
const binding = defineService({ of(channel) {
	return {
		collect: collectPort(channel),
		delivery: deliveryPort(channel),
		ingest: ingestPort(),
		answer: answerPort(channel)
	};
} });
function collectPort(channel) {
	return {
		channel: "gitlab",
		detail: true,
		status: true,
		scope: (project) => channel.scopeOf(project),
		project: (projectId) => channel.project(projectId),
		probe: (projectId, signal) => channel.probe(projectId, signal),
		collect: (context, signal) => channel.collectProject(context, signal),
		collectBranch: (projectId, branch, signal) => ci.branch(channel, projectId, branch, signal),
		onFailure: (project, reason) => console.error(`[gitlab:collect] ${project.name} ${project.remoteUrl} -> ${reason}`)
	};
}
function deliveryPort(channel) {
	return {
		channel: "gitlab",
		detail: true,
		parse: async (value) => resource.parse(value, await channel.site()),
		scope: (target) => resource.source(target),
		projectFor: (target) => channel.projectForRepository(resource.source(target)),
		probe: (projectId, signal) => channel.probe(projectId, signal),
		comments: async (target, signal) => (await channel.pages(target.site, `${resource.apiRoot(target)}/notes`, signal)).rows,
		authorId: (row) => {
			const author = record(row.author);
			return author.id != null ? identity(author.id) : null;
		},
		body: (row) => typeof row.body === "string" ? row.body : "",
		post: async (target, body, signal) => record(await channel.request(target.site, `${resource.apiRoot(target)}/notes`, signal, "POST", { body })),
		commentUrl: (row, target) => {
			resource.validateNote(row, target);
			return `${resource.url(target)}#note_${identity(row.id)}`;
		},
		skipReasons: ["project_unavailable"]
	};
}
function ingestPort() {
	return {
		channel: "gitlab",
		bots: async () => (await db.channelAccount.findByChannel("gitlab")).filter((account) => account.role === "bot"),
		actor: (row) => text(record(row.author).username),
		human: (row, bots) => {
			const author = record(row.author);
			const login = text(author.username);
			return author.bot !== true && row.system !== true && !bots.some((bot) => bot.name.toLowerCase() === login.toLowerCase());
		},
		body: (row) => typeof row.body === "string" ? row.body : typeof row.description === "string" ? row.description : typeof row.state === "string" ? row.state : "",
		url: (row, sourceKind, thread) => sourceKind === "note" ? `${thread.url}#note_${identity(row.id)}` : text(row.web_url),
		ref: (row) => typeof row.source_branch === "string" ? row.source_branch : null,
		at: (row, kind) => kind === "close" ? timestamp(row.closed_at ?? row.updated_at ?? row.created_at) : timestamp(row.created_at),
		createdAt: (row) => timestamp(row.created_at),
		mentioned: gitlabMentioned
	};
}
function answerPort(channel) {
	return {
		channel: "gitlab",
		admin: async (row) => {
			const author = record(row.author);
			const login = text(author.username);
			const accounts = await db.channelAccount.findByChannel("gitlab");
			if (author.bot === true || row.system === true || accounts.some((account) => account.role === "bot" && account.name.toLowerCase() === login.toLowerCase())) return false;
			return administrator.isAdministrator("gitlab", login);
		},
		scope: async (thread) => resource.source(resource.parse(thread.url, await channel.site()))
	};
}
// src/channel/gitlab/service/merge-request.ts
const mergeRequest = defineService({ async observe(remote, projectId, thread, row) {
	const target = resource.parse(thread.url, await remote.site());
	if (target.kind !== "pull") return;
	resource.validateTopic(row, target);
	const state = row.state === "merged" ? "merged" : row.state === "closed" ? "closed" : row.state === "opened" ? "open" : null;
	if (!state) throw new GitLabError("invalid_response");
	if (typeof row.title === "string" && row.title && thread.title !== row.title) await db.thread.setTitle(thread.id, row.title);
	for (const ticket of await db.ticket.listByPullRequest(projectId, thread.url)) {
		await db.ticketThread.link(ticket.id, thread.id, now());
		await db.ticket.setPullRequest(ticket.id, thread.url, state, ticket.ciState);
	}
	for (const ticketId of await db.ticketThread.listTicketIds(thread.id)) {
		const ticket = await db.ticket.findById(ticketId);
		if (!ticket || ticket.projectId !== projectId || ticket.prUrl !== thread.url || [
			"done",
			"completed",
			"cancelled"
		].includes(ticket.status)) continue;
		await db.ticket.setPullRequest(ticketId, thread.url, state, ticket.ciState);
	}
	if (state === "open") return;
	await remote.threadClosed(projectId, thread, state, timestamp(row.merged_at ?? row.closed_at ?? row.updated_at));
} });
// src/channel/gitlab/channel.ts
const INITIAL_CURSOR = { since: "1970-01-01T00:00:00.000Z" };
var GitLabChannel = class {
	runner;
	ports;
	constructor(runner = new FetchGitLabRunner()) {
		this.runner = runner;
		this.ports = binding.of(this);
	}
	async site() {
		await hosts.ready();
		return gitlabSite((await db.channel.findById("gitlab"))?.host ?? null);
	}
	async normalize(value) {
		return resource.url(resource.parse(value, await this.site()));
	}
	async readable(value) {
		try {
			await this.normalize(value);
			return true;
		} catch {
			return false;
		}
	}
	async request(site, path, signal, method = "GET", body) {
		signal?.throwIfAborted();
		return this.runner.request({
			site,
			path,
			method,
			body,
			signal
		});
	}
	async project(projectId) {
		const project$1 = (await project.list()).find((project) => project.id === projectId);
		if (!project$1 || !resource.remote(project$1.remoteUrl, await this.site())) throw new GitLabError("unknown_repository");
		if (!project$1.enabled) throw new GitLabError("project_disabled");
		if (project$1.available === false) throw new GitLabError("project_unavailable");
		return project$1;
	}
	/** 仓库唯一对应一个启用项目时返回它；没有项目或不止一个都不猜。 */
	async bindingProject(site, repository) {
		const projects = (await db.project.listAll()).filter((project) => project.enabled && resource.remote(project.remoteUrl, site)?.repository === repository);
		return projects.length === 1 ? projects[0].id : null;
	}
	async projectForRepository(repository) {
		const site = await this.site();
		const matches = (await db.project.listAll()).filter((project) => {
			if (!project.enabled) return false;
			const remote = resource.remote(project.remoteUrl, site);
			return remote && resource.source(remote) === repository;
		});
		if (matches.length !== 1) throw new GitLabError(matches.length ? "ambiguous_repository" : "unknown_repository");
		return matches[0];
	}
	async scopeOf(project$2) {
		const current = "available" in project$2 ? project$2 : (await project.list()).find((row) => row.id === project$2.id);
		if (!current || current.available === false) return null;
		const target = resource.remote(current.remoteUrl, await this.site());
		return target ? resource.source(target) : null;
	}
	async probe(projectId, signal) {
		const project = await this.project(projectId);
		const channel = await db.channel.findById("gitlab");
		if (!channel?.enabled) throw new GitLabError("channel_disabled");
		const site = gitlabSite(channel.host);
		await hosts.ready();
		const target = resource.remote(project.remoteUrl, site);
		const bots = (await db.channelAccount.findByRole("gitlab", "bot")).filter((account) => account.status === "online");
		const account = record(await this.request(site, "user", signal));
		const providerId = identity(account.id);
		const login = text(account.username);
		if (!bots.some((bot) => bot.name.toLowerCase() === login.toLowerCase()) || account.state !== void 0 && account.state !== "active") throw new GitLabError("account_mismatch");
		const remote = record(await this.request(site, `projects/${encodeURIComponent(target.repository)}`, signal));
		const webUrl = text(remote.web_url);
		await hosts.learn(site, webUrl);
		if (text(remote.path_with_namespace) !== target.repository || resource.source(resource.remote(webUrl, site) ?? {
			site: "",
			repository: ""
		}) !== resource.source(target)) throw new GitLabError("repository_mismatch");
		const result = {
			providerId,
			login,
			repositoryId: identity(remote.id)
		};
		const previous = await courier.state("gitlab", resource.source(target), "verified_environment");
		if (previous && (previous.providerId !== providerId || previous.repositoryId !== result.repositoryId)) throw new GitLabError("environment_identity_changed");
		await courier.record("gitlab", resource.source(target), "verified_environment", result);
		return result;
	}
	async requestValue(site, path, signal, headers) {
		const value = await this.runner.request({
			site,
			method: "GET",
			path,
			withEtag: true,
			...headers ? { headers } : {},
			...signal ? { signal } : {}
		});
		return {
			body: value?.body ?? null,
			etag: value?.etag ?? null,
			notModified: value?.notModified === true
		};
	}
	async pages(site, path, signal, since, etag) {
		const stamp = since && /(?:^|\/)projects\/[^/]+\/(?:issues|merge_requests)(?:\?|$)/.test(path) ? `&updated_after=${encodeURIComponent(since)}` : "";
		return courier.pages(async (page) => {
			const url = `${path + (path.includes("?") ? "&" : "?")}per_page=100&page=${page}${stamp}`;
			const headers = page === 1 && etag ? { "if-none-match": etag } : void 0;
			const value = await this.requestValue(site, url, signal, headers);
			if (value.notModified) return {
				rows: [],
				notModified: true,
				etag: value.etag
			};
			return {
				rows: array(value.body).map(record),
				notModified: false,
				etag: value.etag
			};
		});
	}
	async read(value, offset = 0, limit = 50, signal) {
		const target = resource.parse(value, await this.site());
		const project = await this.projectForRepository(resource.source(target));
		await this.probe(project.id, signal);
		const main = record(await this.request(target.site, resource.apiRoot(target), signal));
		resource.validateTopic(main, target);
		const notes = (await this.pages(target.site, `${resource.apiRoot(target)}/notes?sort=asc&order_by=updated_at`, signal)).rows;
		const items = [resource.item(main, target.kind, target), ...notes.map((row) => resource.item(row, "comment", target)).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))];
		return {
			...courier.page(items, offset, limit),
			next_resource: null
		};
	}
	async harvest(signal) {
		return courier.harvest(this.ports.collect, signal);
	}
	async collect(projectId, branch, signal) {
		return courier.collect(this.ports.collect, projectId, branch, signal);
	}
	async publish(inboxId, signal) {
		return courier.publish(this.ports.delivery, inboxId, signal);
	}
	async flush(signal) {
		return courier.flush(this.ports.delivery, signal);
	}
	advance(_cursor, _rows, startedAt) {
		return { since: cursorAt(startedAt) };
	}
	async collectProject(context, signal) {
		const site = await this.site();
		const scope = context.scope;
		const project = await this.project(context.projectId);
		const target = resource.remote(project.remoteUrl, site);
		if (!target) throw new GitLabError("unknown_repository");
		const repository = target.repository;
		const owner = await this.bindingProject(site, repository);
		if (owner) await bindThreads({
			channel: "gitlab",
			refPrefix: `${resource.source(target)}:`,
			projectId: owner
		});
		for (const kind of ["issue", "pull"]) await context.attempt(kind, async () => {
			await courier.stream({
				channel: "gitlab",
				scope,
				name: kind,
				initial: INITIAL_CURSOR,
				read: (cursor) => this.pages(site, `projects/${encodeURIComponent(repository)}/${kind === "issue" ? "issues" : "merge_requests"}?state=all&scope=all&order_by=updated_at&sort=asc`, signal, cursor.since, cursor.etag ?? void 0),
				advance: (cursor, rows, startedAt) => this.advance(cursor, rows, startedAt),
				accept: async (row) => {
					const resourceTarget = {
						site,
						repository,
						kind,
						number: number(row.iid)
					};
					resource.validateTopic(row, resourceTarget);
					const thread = await this.ensureThread(resourceTarget, row, owner);
					await courier.ingest(this.ports.ingest, thread, row, row.state === "closed" || row.state === "merged" ? "close" : "open", context.baseline, kind);
					if (kind === "pull") await mergeRequest.observe(this, context.projectId, thread, row);
				},
				signal
			});
		});
		for (const thread of await db.thread.listByChannel("gitlab")) {
			const url = thread.url;
			if (!url || !["issue", "pull"].includes(thread.kind)) continue;
			const ticketIds = await db.ticketThread.listTicketIds(thread.id);
			if (!await courier.polled(ticketIds, thread.updatedAt)) continue;
			await context.attempt(thread.refId, async () => {
				const threadTarget = resource.parse(url, site);
				if (threadTarget.repository !== repository) return;
				if (threadTarget.kind === "pull" && ticketIds.length) {
					const current = record(await this.request(site, resource.apiRoot(threadTarget), signal));
					await mergeRequest.observe(this, context.projectId, thread, current);
				}
				await courier.stream({
					channel: "gitlab",
					scope,
					name: `notes:${threadTarget.kind}:${threadTarget.number}`,
					initial: INITIAL_CURSOR,
					read: (cursor) => this.pages(site, `${resource.apiRoot(threadTarget)}/notes?sort=asc&order_by=updated_at`, signal, cursor.since, cursor.etag ?? void 0),
					advance: (cursor, rows, startedAt) => this.advance(cursor, rows, startedAt),
					accept: async (row) => {
						resource.validateNote(row, threadTarget);
						await courier.answers(this.ports.answer, thread, row, context.environment, "note");
						await courier.ingest(this.ports.ingest, thread, row, "comment", context.baseline, "note");
					},
					signal
				});
			});
		}
		const branch = await ci.defaultBranch(this, site, repository, signal);
		if (branch) await this.ciBranch(context, branch, signal);
		for (const ref of await ci.activeBranches(this, site, repository, signal)) {
			if (ref === branch) continue;
			await this.ciBranch(context, ref, signal);
		}
	}
	async ciBranch(context, branch, signal) {
		try {
			await ci.branch(this, context.projectId, branch, signal);
		} catch (error) {
			if (signal?.aborted) return;
			context.fail(error, `ci:${branch}`);
		}
	}
	async ensureThread(target, row, projectId) {
		return recordThread({
			channel: "gitlab",
			refId: `${resource.source(target)}:${target.kind}:${target.number}`,
			kind: target.kind,
			title: text(row.title),
			url: text(row.web_url),
			createdAt: timestamp(row.created_at),
			updatedAt: timestamp(row.updated_at),
			projectId
		});
	}
	async threadClosed(projectId, thread, outcome, at) {
		await closeThread({
			channel: "gitlab",
			projectId,
			thread,
			outcome,
			at,
			closeIssue: async (url) => {
				const target = resource.parse(url, await this.site());
				if (target.kind !== "issue") return;
				await this.request(target.site, resource.apiRoot(target), void 0, "PUT", { state_event: "close" });
			}
		});
	}
};
const gitlab = new GitLabChannel();
// src/ai/_shared/tools/channel.ts
async function triggerRound(trigger) {
	const row = await db.sourceState.find(trigger.channelId, `trigger_meta:${trigger.id}`);
	if (!row) return;
	try {
		const parsed = JSON.parse(row.value);
		if (parsed && typeof parsed === "object" && !Array.isArray(parsed) && "round" in parsed) return parsed.round;
	} catch {}
}
async function readGroupTarget(refs, target, offset, limit, exec, detailed) {
	if (!isChatChannelId(target.channelId)) throw new Error("目标渠道不可用");
	const chatChannel = chat.getChannel(target.channelId);
	if (!chatChannel) throw new Error(`聊天渠道 ${target.channelId} 不可用`);
	if (target.channelId === "ds-bot") {
		const address = parseDsBotChatId(target.targetId);
		if (address?.scope === "group") {
			const threadId = `ds-bot:group:${target.targetId}`;
			const thread = await db.thread.findById(threadId);
			if (thread) {
				await markThread(exec, thread.id);
				const rendered = channelMessages(refs, await chatChannel.readThread(thread.id, offset, limit, exec.signal), thread);
				if (detailed) return JSON.stringify(rendered);
				return renderChatTimeline(rendered.thread, rendered.items, rendered.next_offset, rendered.next_resource, rendered.trigger);
			}
			const live = readDsBotGroupHistory(address.roomId, address.botId);
			if (!live) return detailed ? JSON.stringify({
				thread: null,
				items: [],
				next_offset: null,
				next_resource: null,
				unavailable: "history_unavailable"
			}) : "items=0\nunavailable=history_unavailable";
			await markThread(exec, threadId);
			const page = live.items.slice(offset, offset + limit);
			const nextOffset = offset + page.length < live.items.length ? offset + page.length : null;
			const threadView = {
				id: refs.short("th", threadId),
				channelId: "ds-bot",
				kind: "chat",
				title: live.title,
				url: `thread/${threadId}`
			};
			const items = page.map((item) => ({
				...item,
				id: refs.short("m", item.id)
			}));
			if (detailed) return JSON.stringify({
				thread: threadView,
				items,
				next_offset: nextOffset,
				next_resource: null
			});
			return renderChatTimeline(threadView, items, nextOffset, null);
		}
	}
	const thread = (await db.thread.listByChannel(target.channelId)).filter((thread) => thread.kind === "chat" && extractChatScopeAndId(target.channelId, thread.refId).scope === "group" && extractChatScopeAndId(target.channelId, thread.refId).chatId === target.targetId).sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))[0];
	if (thread) {
		await markThread(exec, thread.id);
		const rendered = channelMessages(refs, await chatChannel.readThread(thread.id, offset, limit, exec.signal), thread);
		if (detailed) return JSON.stringify(rendered);
		return renderChatTimeline(rendered.thread, rendered.items, rendered.next_offset, rendered.next_resource, rendered.trigger);
	}
	const items = (await readChatArchive(target.channelId, target.targetId)).map((item) => ({
		id: item.messageId,
		kind: "message",
		actor: item.senderName || item.senderId,
		body: item.text,
		url: item.url ?? `thread/${target.channelId}:group:${target.targetId}`,
		createdAt: item.createdAt,
		updatedAt: item.createdAt
	}));
	const page = items.slice(offset, offset + limit);
	const nextOffset = offset + page.length < items.length ? offset + page.length : null;
	if (detailed) return JSON.stringify({
		thread: null,
		items: page,
		next_offset: nextOffset,
		next_resource: null
	});
	return renderDiscussion(shortenChannelItems(refs, page, target.channelId), nextOffset, null);
}
function assertNoChatOnlyOptions(args, contextLabel) {
	if (args.includeDismissed !== void 0 || args.pattern !== void 0 || args.latest !== void 0) throw new Error(`includeDismissed、pattern、latest 仅适用于读取聊天消息，不能用于 ${contextLabel}`);
}
function buildChatReadOptions(args) {
	if (args.includeDismissed === void 0 && args.pattern === void 0 && args.latest === void 0) return void 0;
	return {
		...args.includeDismissed !== void 0 ? { includeDismissed: args.includeDismissed } : {},
		...args.pattern !== void 0 ? { pattern: args.pattern } : {},
		...args.latest !== void 0 ? { latest: args.latest } : {}
	};
}
async function readChatContext(thread, identity) {
	const channel = thread.channelId;
	if (thread.kind !== "chat" || !isChatChannelId(channel)) return;
	const { scope, chatId } = extractChatScopeAndId(channel, thread.refId);
	const config = await chat.loadConfig(channel);
	const ownerAgentId = identity.mainAgentId ?? thread.mainAgentId;
	const ownerAgent = ownerAgentId ? await db.mainAgent.findById(ownerAgentId) : void 0;
	const groupOverride = scope === "group" ? config.groups.find((g) => g.chatId === chatId) : void 0;
	const effectivePersona = resolveEffectivePersona({
		mainAgentPersona: ownerAgent?.persona,
		channelPersona: config.chatPersona,
		channelPersonaMode: config.chatPersonaMode,
		groupPersona: groupOverride?.chatPersona,
		groupPersonaMode: groupOverride?.chatPersonaMode
	});
	const context = {
		channel,
		scope,
		chatId,
		...effectivePersona && { persona: effectivePersona }
	};
	if (channel !== "ds-bot" || scope !== "group") return context;
	const facts = isGroupListened(config, chatId) && thread.id === `ds-bot:group:${chatId}` ? await meshRoomContext(chatId, resolveGroupPolicy(config, chatId).defaultProjectId) : void 0;
	if (!facts) return {
		...context,
		room: null
	};
	const projects = facts.projects.filter((project) => identity.role === "orchestrator" || identity.role === "reception" || project.id === identity.projectId);
	return {
		...context,
		room: {
			...facts,
			projects,
			defaultProjectId: projects.find((p) => p.id === facts.defaultProjectId)?.id
		}
	};
}
const read_channel = defineTool({
	name: "read_channel",
	description: "统一读取渠道话题、触发上下文、工单关联来源或外部 GitHub/GitLab 资源。默认返回精简文本；需要未摘要或未截断的完整信息时用 response_format=detailed。Worker 可只读本任务来源、所有群聊、工单与仓库 Issue/PR，不能读取非本任务私聊。",
	parameters: {
		resource: {
			type: "string",
			required: true,
			description: "话题 th:…（默认消息）、触发 tr:…（默认元信息），也可用完整 ID 或加 thread/、trigger/ 前缀；ticket/<工单号>；GitHub/GitLab URL 或 github/...、github:...、gitlab/...、gitlab:...。"
		},
		view: {
			type: "string",
			enum: [
				"messages",
				"meta",
				"message",
				"parent",
				"root",
				"around"
			],
			description: "messages 读消息（话题默认，DS Bot 群含其他 Bot 的公开发言）；meta 读来源资料（触发默认），聊天返回 chatContext 人设，DS Bot 群的 chatContext.room 含成员、公告、目标、待办和关联项目。message/parent/root/around 仅用于聊天 trigger/<id> 取原消息、父消息、根消息或周边对话。"
		},
		offset: {
			type: "integer",
			description: "从上一次的 next_offset 续读；0 表示起点（latest=true 时从末尾往前偏移）。"
		},
		limit: {
			type: "integer",
			description: "本次最多返回多少条（1–100，默认 50）。"
		},
		latest: {
			type: "boolean",
			description: "聊天记录传 true 时从最新消息往前取最近 limit 条（页内仍按时间正序排列，适合核对群聊近期上下文）。"
		},
		includeDismissed: {
			type: "boolean",
			description: "群聊历史默认折叠旁听跳过的闲聊片段；传 true 时展开全部被折叠的原始闲聊消息。"
		},
		pattern: {
			type: "string",
			description: "按正则表达式（忽略大小写，最长 200 字符）在聊天消息中检索匹配项；配合 includeDismissed=true 可一并搜索闲聊归档。"
		},
		response_format: responseFormat
	},
	output: {
		schema: {
			type: "string",
			description: "渠道内容分片与续页游标。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		const offset = args.offset ?? 0;
		const limit = args.limit ?? 50;
		if (!Number.isInteger(offset) || offset < 0 || !Number.isInteger(limit) || limit < 1 || limit > 100) throw new Error("offset 必须非负，limit 必须在 1–100");
		const detailed = wantsDetailed(args.response_format);
		const refs = await references.load(identity);
		const { triggerId, threadId, ticketId, resource } = await channelResource(refs, args.resource);
		const view = args.view;
		const chatReadOptions = buildChatReadOptions(args);
		const handle = args.resource.trim();
		if (handle.startsWith("tgt_")) {
			const resolved = await chatEnvironment.readTarget(identity, handle);
			if (resolved.status === "gone") {
				if (exec.agent) await chatEnvironment.targetGone(exec.agent, identity);
				throw new Error("target_gone: 目标已删除或已移出群");
			}
			if (resolved.status === "denied") throw new Error("scope_denied: 当前角色无权访问该目标");
			if (resolved.status !== "ok") throw new Error("target_gone: 目标已删除或已移出群");
			if (view && view !== "messages" && view !== "meta") throw new Error("读取 target 仅支持 view=messages 或 meta");
			if (view === "meta" || chatReadOptions?.pattern !== void 0) return detailed ? JSON.stringify({ target: resolved.target }) : renderTargetMeta(resolved.target);
			if (resolved.target.targetType === "group") return readGroupTarget(refs, resolved.target, offset, limit, exec, detailed);
			return detailed ? JSON.stringify({
				target: resolved.target,
				thread: null,
				items: [],
				next_offset: null,
				next_resource: null,
				unavailable: "history_unavailable"
			}) : "items=0\nunavailable=history_unavailable";
		}
		const links = identity.role === "worker" && identity.ticketId ? await db.ticketThread.listByTicket(identity.ticketId) : [];
		const allowedThreads = new Set(links.map((link) => link.threadId));
		if (triggerId !== void 0) {
			const trigger = await db.trigger.findById(triggerId);
			if (!trigger) throw new Error("触发不存在");
			const thread = await db.thread.findById(trigger.threadId);
			if (!thread || thread.channelId !== trigger.channelId) throw new Error("触发来源不存在");
			assertRoleCanReadThread(identity.role, thread, allowedThreads);
			await markThread(exec, thread.id);
			const targetView = view ?? "meta";
			if (targetView === "meta") {
				assertNoChatOnlyOptions(args, "trigger/<id> 的 meta 视图");
				const contexts = await filterContextThreadsForRole(identity.role, await db.triggerThread.listContextThreads(trigger.id), allowedThreads);
				const items = [channelTrigger(refs, trigger, thread, {
					round: await triggerRound(trigger),
					contexts
				})].slice(offset, offset + limit);
				const chatContext = items.length ? channelContext(refs, await readChatContext(thread, identity)) : void 0;
				const strength = await triggerStrength(trigger);
				const authority = await resolveChatTriggerAuthority(trigger, thread);
				const facts = {
					strength,
					...authority ? {
						senderRole: authority.role,
						permission: authority.permission,
						canReadRepo: authority.canReadRepo,
						canPropose: authority.canPropose,
						canDispatch: authority.canDispatch,
						scope: authority.scope
					} : {}
				};
				if (detailed) return JSON.stringify({
					items: items.map((item) => ({
						...item,
						...facts
					})),
					thread: channelThread(refs, thread),
					chatContext,
					next_offset: null,
					next_resource: null
				});
				if (!items.length) return "items=0";
				return renderTriggerMeta({
					...items[0],
					...facts
				}, channelThread(refs, thread), chatContext);
			}
			if (thread.kind === "chat" && isChatChannelId(thread.channelId)) {
				const chatChannel = chat.getChannel(thread.channelId);
				if (!chatChannel) throw new Error(`聊天渠道 ${thread.channelId} 不可用`);
				const mode = targetView === "messages" ? "thread" : targetView;
				const rendered = channelMessages(refs, await chatChannel.readTrigger(trigger.id, mode, offset, limit, exec.signal, chatReadOptions), thread, trigger, { round: await triggerRound(trigger) });
				if (detailed) return JSON.stringify(rendered);
				return renderChatTimeline(rendered.thread, rendered.items, rendered.next_offset, rendered.next_resource, rendered.trigger);
			}
			if ((thread.channelId === "github" || thread.channelId === "gitlab") && thread.url) {
				if (targetView !== "messages") throw new Error(`view=${targetView} 仅适用于聊天渠道触发`);
				assertNoChatOnlyOptions(args, "GitHub/GitLab 触发");
				const adapter = thread.channelId === "gitlab" ? gitlab : github;
				const normalized = await adapter.normalize(thread.url);
				const result = await adapter.read(normalized, offset, limit, exec.signal);
				const triggerOut = channelTrigger(refs, trigger, thread, { round: await triggerRound(trigger) });
				const threadOut = channelThread(refs, thread);
				if (detailed) return JSON.stringify({
					trigger: triggerOut,
					thread: threadOut,
					...result
				});
				return renderDiscussion(shortenChannelItems(refs, result.items, thread.id), result.next_offset, result.next_resource, {
					trigger: {
						...triggerOut,
						strength: await triggerStrength(trigger)
					},
					thread: threadOut
				});
			}
			throw new Error(`当前触发不支持 view=${targetView}`);
		}
		if (threadId !== void 0) {
			const thread = await db.thread.findById(threadId);
			if (!thread) throw new Error("话题不存在");
			assertRoleCanReadThread(identity.role, thread, allowedThreads);
			await markThread(exec, thread.id);
			const targetView = view ?? "messages";
			if (targetView === "message" || targetView === "parent" || targetView === "root" || targetView === "around") throw new Error("读取话题 thread/<id> 时 view 仅支持 messages 或 meta；查看单条/引用/周边消息请传 trigger/<triggerId>");
			if (targetView === "meta" || thread.kind === "ci") {
				assertNoChatOnlyOptions(args, thread.kind === "ci" ? "CI 话题" : "thread/<id> 的 meta 视图");
				const metadata = channelThread(refs, thread);
				const items = [metadata].slice(offset, offset + limit);
				const nextResource = thread.kind === "issue" || thread.kind === "pull" ? metadata.url : null;
				if (thread.kind === "ci" && targetView === "messages") {
					if (detailed) return JSON.stringify({
						thread: metadata,
						items,
						next_offset: null,
						next_resource: null
					});
					return renderThreadMeta(metadata, void 0);
				}
				const chatContext = items.length ? channelContext(refs, await readChatContext(thread, identity)) : void 0;
				if (detailed) return JSON.stringify({
					items,
					chatContext,
					next_offset: null,
					next_resource: nextResource
				});
				if (!items.length) return "items=0";
				return renderThreadMeta(metadata, chatContext, nextResource);
			}
			if (thread.kind === "chat" && isChatChannelId(thread.channelId)) {
				const chatChannel = chat.getChannel(thread.channelId);
				if (!chatChannel) throw new Error(`聊天渠道 ${thread.channelId} 不可用`);
				const rendered = channelMessages(refs, await chatChannel.readThread(thread.id, offset, limit, exec.signal, chatReadOptions), thread);
				if (detailed) return JSON.stringify(rendered);
				return renderChatTimeline(rendered.thread, rendered.items, rendered.next_offset, rendered.next_resource, rendered.trigger);
			}
			if ((thread.channelId === "github" || thread.channelId === "gitlab") && thread.url) {
				assertNoChatOnlyOptions(args, "GitHub/GitLab 话题");
				const adapter = thread.channelId === "gitlab" ? gitlab : github;
				const normalized = await adapter.normalize(thread.url);
				const result = await adapter.read(normalized, offset, limit, exec.signal);
				const threadOut = channelThread(refs, thread);
				if (detailed) return JSON.stringify({
					thread: threadOut,
					...result
				});
				return renderDiscussion(shortenChannelItems(refs, result.items, thread.id), result.next_offset, result.next_resource, { thread: threadOut });
			}
			const metadata = channelThread(refs, thread);
			const items = [metadata].slice(offset, offset + limit);
			if (detailed) return JSON.stringify({
				thread: metadata,
				items,
				next_offset: null,
				next_resource: null
			});
			if (!items.length) return "items=0";
			return renderThreadMeta(metadata, void 0);
		}
		if (ticketId !== void 0) {
			if (view !== void 0 && view !== "meta") throw new Error("读取 ticket/<id> 不支持该 view，请省略或传 meta；读取正文请跟进返回的 thread/<id>");
			assertNoChatOnlyOptions(args, "ticket/<id>");
			const ticket = await db.ticket.findById(ticketId);
			if (!ticket) throw new Error("工单不存在");
			const ticketLinks = await db.ticketThread.listByTicket(ticket.id);
			const accessibleLinks = await filterTicketThreadsForRole(identity.role, identity.ticketId, ticket.id, ticketLinks, allowedThreads);
			const accessibleContexts = await filterContextThreadsForRole(identity.role, await db.ticketContextThread.listByTicket(ticket.id), allowedThreads);
			for (const link of accessibleLinks) await markThread(exec, link.threadId);
			const items = [
				ticket,
				...accessibleLinks.map((link) => ({
					relation: link.relation === "context" ? "context" : "source",
					resource: `thread/${refs.short("th", link.threadId)}`
				})),
				...accessibleContexts.map((link) => ({
					relation: "context",
					resource: `thread/${refs.short("th", link.threadId)}`
				}))
			];
			const page = items.slice(offset, offset + limit);
			const followups = await triggerRouting.ticketFollowups(ticket.id);
			const nextOffset = offset + page.length < items.length ? offset + page.length : null;
			if (detailed) return shortJson(refs, {
				items: page,
				followups,
				next_offset: nextOffset,
				next_resource: null
			});
			const shortened = shortenValue(refs, {
				items: page,
				followups: followups.map((row) => ({
					...row,
					id: refs.short("i", row.id)
				})),
				next_offset: nextOffset,
				next_resource: null
			});
			const pendingAsks = (await db.inbox.listByTicket(ticket.id)).filter(isOpenAsk).map((row) => ({
				id: refs.short("i", row.id),
				message: refs.text(row.message)
			}));
			return renderTicketDetail(shortened.items, pendingAsks, nextOffset, shortened.followups);
		}
		const gitResource = resource.startsWith("github/") ? `https://github.com/${resource.slice(7)}` : resource;
		const isGitHub = gitResource.startsWith("github:") || (() => {
			try {
				const url = new URL(gitResource);
				return url.origin === "https://github.com" && !url.username && !url.password;
			} catch {
				return false;
			}
		})();
		const isGitLab = !isGitHub && await gitlab.readable(gitResource);
		if (!isGitHub && !isGitLab) throw new Error("不支持的渠道资源（支持 thread/<id>、trigger/<id>、ticket/<id> 以及 GitHub/GitLab 地址）");
		if (view !== void 0 && view !== "messages") throw new Error("读取外部 GitHub/GitLab 地址时 view 仅支持 messages 或省略");
		assertNoChatOnlyOptions(args, "GitHub/GitLab 资源");
		const adapter = isGitLab ? gitlab : github;
		const target = await adapter.normalize(gitResource);
		try {
			const matched = await db.thread.findByRef(isGitLab ? "gitlab" : "github", gitResource.replace(/^https?:\/\/[^/]+\//, "").replace(/\/pull\//, ":").replace(/\/issues\//, ":"));
			if (matched) await markThread(exec, matched.id);
		} catch {}
		const result = await adapter.read(target, offset, limit, exec.signal);
		if (detailed) return JSON.stringify(result);
		return renderDiscussion(shortenChannelItems(refs, result.items), result.next_offset, result.next_resource);
	}
});
function replyResponse(refs, row, purpose, delivery) {
	const failed = row.deliveryState === "failed" && row.nextRetryAt === null;
	return line(`${row.status === "cancelled" ? "cancelled" : row.status === "done" ? "done" : failed ? "stalled" : row.kind === "ask" ? "asked" : "queued"} ${refs.short("i", row.id)}`, `purpose=${row.replyPurpose ?? purpose}`, `role=${row.origin}`, failed && row.deliveryError ? `error=${row.deliveryError}` : void 0, delivery ? `delivery=${delivery}` : void 0);
}
async function assertResultReady(triggerId, threadId, identity) {
	const linked = await db.inbox.listTriggerTicketIds(triggerId);
	let tickets = (await Promise.all(linked.map((id) => db.ticket.findById(id)))).filter((ticket) => Boolean(ticket));
	if (!tickets.length) {
		const links = await db.ticketThread.listByThread(threadId);
		tickets = (await Promise.all(links.map((link) => db.ticket.findById(link.ticketId)))).filter((ticket) => Boolean(ticket));
	}
	if (identity.role === "manager" && identity.projectId) tickets = tickets.filter((ticket) => ticket.projectId === identity.projectId);
	if (!tickets.length) throw new Error("result 需要关联工单支撑：当前触发没有属于本项目的工单，不能交付最终结果");
	for (const ticket of tickets) {
		if (ticket.status === "cancelled") continue;
		if ([
			"review",
			"done",
			"completed"
		].includes(ticket.status) || ticket.prState === "merged") return;
		const latest = (await db.worker.listByTicket(ticket.id)).toSorted((left, right) => left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id)).at(-1);
		if (latest && (latest.reportState === "ready" || latest.reportState === "dropped")) return;
	}
	const summary = tickets.map((ticket) => `${ticket.id}(${ticket.status})`).join("、");
	throw new Error(`result 只能在工单就绪或结束后发送：当前工单未就绪（${summary}）`);
}
function isDirectBotDelegation(thread) {
	if (thread.channelId !== "ds-bot" || thread.kind !== "chat") return false;
	const refId = thread.refId.startsWith("c2c:") ? thread.refId.slice(4) : thread.refId;
	const address = parseDsBotChatId(refId);
	return address?.scope === "direct" && Boolean(address.workId);
}
async function noticeReply(args, identity, exec, refs) {
	const targetHandle = args.target?.trim();
	if (!targetHandle) throw new Error("notice 必须提供环境注入的 target 句柄");
	if (!args.text?.trim()) throw new Error("notice 必须提供 text");
	const resolved = await chatEnvironment.readTarget(identity, targetHandle);
	if (resolved.status === "gone") {
		if (exec.agent) await chatEnvironment.targetGone(exec.agent, identity);
		throw new Error("target_gone: 目标已删除或已移出群");
	}
	if (resolved.status === "denied") throw new Error("scope_denied: 当前角色无权向该目标发送");
	if (resolved.status !== "ok") throw new Error("target_gone: 目标已删除或已移出群");
	const target = resolved.target;
	if (!isChatChannelId(target.channelId)) throw new Error("notice 只能发往聊天渠道目标");
	const idempotency = args.idempotencyKey?.trim();
	const dedupeKey = replyKey(JSON.stringify([
		target.channelId,
		target.targetType,
		target.targetId,
		idempotency ?? null,
		idempotency ? null : args.text
	]), "notice");
	const row = await db.inbox.enqueueNotice({
		id: dedupeKey,
		type: "user",
		origin: identity.role,
		kind: "notice",
		replyPurpose: "notice",
		dedupeKey,
		channelId: target.channelId,
		targetType: target.targetType,
		targetId: target.targetId,
		mainAgentId: identity.mainAgentId ?? null,
		projectId: identity.projectId ?? null,
		supervisorId: identity.supervisorId ?? null,
		workerId: null,
		triggerId: null,
		threadId: null,
		ticketId: null,
		message: args.text
	});
	if (row.status === "pending") chat.getChannel(target.channelId)?.publish(row.id).catch(() => void 0);
	return replyResponse(refs, row, "notice");
}
const send_channel = defineTool({
	name: "send_channel",
	description: "统一对外发送入口：ack 确认收到，answer 回答已有问题或回复 Bot 委托，result 交付最终结果或回复 Bot 委托，notice 按 target 句柄单向通知；ack/answer/result 用 triggerId，notice 不建立 ask。前台接待（reception）对聊天渠道直接发声；主编排（orchestrator）与项目编排（manager）在 Git 渠道直接发言，在普通聊天渠道自动中继给前台接待统一转述。queued 不等于已送达；向人提问、选项、建单审批和面板提问用 ask_user。",
	parameters: {
		purpose: {
			type: "string",
			enum: [
				"ack",
				"answer",
				"result",
				"notice"
			],
			required: true,
			description: "ack 确认收到一条触发，不占 result 位；answer 回答已有问题（含 DS Bot Bot 委托）；result 交付已就绪或已结束工单的最终结果（DS Bot Bot 直接委托可直接最终回复）；notice 用 target 单向通知，不建立 ask。"
		},
		triggerId: {
			type: "string",
			description: "目标触发的 tr:… 或完整 ID；ack、answer、result 必填。"
		},
		target: {
			type: "string",
			description: "notice 必填：环境注入的稳定 target 句柄；显示名不能代替句柄，不要按名称猜目标。"
		},
		idempotencyKey: {
			type: "string",
			description: "notice 可选：与 target、purpose 一起参与去重的调用方键，重试沿用同一个键。"
		},
		text: {
			type: "string",
			description: "正文，像人话；各 purpose 均必填。渠道上限由对应 skill 说明。"
		},
		mentionUserIds: {
			type: "array",
			items: { type: "string" },
			description: "可选，定向 @ 提醒的成员 ID 列表（如飞书 open_id），仅在支持 @ 的聊天渠道生效。"
		},
		cardMode: {
			type: "string",
			enum: [
				"auto",
				"text",
				"card"
			],
			description: "可选，飞书卡片呈现模式：auto（默认，长文本/代码块/表格自动卡片）、text（强制纯文本/富文本）、card（强制卡片）。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "单行回执：状态、消息短 id、purpose 与 role；投递失败时附 error。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role !== "reception" && identity.role !== "orchestrator" && identity.role !== "manager") throw new Error("仅前台接待、主编排或项目编排可调用");
		const refs = await references.load(identity);
		const purpose = args.purpose;
		if (purpose === "notice") return noticeReply(args, identity, exec, refs);
		if (!args.triggerId?.trim()) throw new Error(`${purpose} 必须提供 triggerId`);
		if (!args.text?.trim()) throw new Error(`${purpose} 必须提供 text`);
		const trigger = await db.trigger.findById(refs.resolve("tr", args.triggerId.trim()));
		if (!trigger) throw new Error("触发不存在");
		const thread = await db.thread.findById(trigger.threadId);
		if (!thread || thread.kind === "ci" || thread.kind !== "chat" && !thread.url) throw new Error("该触发没有可回复地址");
		requireObserved(exec, thread.id, "reply");
		if (identity.role === "manager" && thread.projectId !== identity.projectId) {
			const tickets = await Promise.all((await db.ticketThread.listByThread(thread.id)).filter((link) => link.relation !== "context").map((link) => db.ticket.findById(link.ticketId)));
			if (!(identity.projectId ? await db.inbox.isRoutedToManager(identity.projectId, trigger.id) : false) && !tickets.some((ticket) => ticket?.projectId === identity.projectId)) throw new Error("触发不属于当前项目");
		}
		if (purpose === "result" && !isDirectBotDelegation(thread)) await assertResultReady(trigger.id, thread.id, identity);
		const subscribed = await isThreadSubscribedForTrigger(thread.id, trigger.at);
		if (!addressedToBot({
			mentioned: Boolean(trigger.mentioned),
			subscribed
		})) {
			if (thread.kind === "chat") throw new Error("这条群聊消息没有 @ bot，也没有对应建单订阅，不能直接对外发言：若需人工确认建单请调用 ask_user（附 triggerId 与 approval），无需跟进则保持静默并结束邮件");
			throw new Error("这条消息没有 @ bot，也不是已订阅话题上的跟进：只做分诊记录，不对外发言");
		}
		const mentionUserIds = Array.isArray(args.mentionUserIds) ? args.mentionUserIds.map((id) => id.trim()).filter(Boolean) : [];
		const cardMode = args.cardMode === "auto" || args.cardMode === "text" || args.cardMode === "card" ? args.cardMode : void 0;
		const targetMainAgentId = identity.mainAgentId ?? thread.mainAgentId ?? void 0;
		if (thread.kind === "chat" && (identity.role === "orchestrator" || identity.role === "manager") && !isDirectBotDelegation(thread) && await session.findReception(targetMainAgentId)) {
			const { row, mainAgentId } = await relayChatReplyToReception({
				origin: identity.role,
				mainAgentId: identity.mainAgentId ?? thread.mainAgentId ?? null,
				projectId: identity.projectId ?? thread.projectId,
				supervisorId: identity.supervisorId ?? null,
				triggerId: trigger.id,
				threadId: thread.id,
				text: args.text,
				mentionUserIds,
				cardMode
			});
			inbox.deliver().catch(() => void 0);
			return line(`relayed_to_reception ${refs.short("i", row.id)}`, `purpose=${purpose}`, `target=reception`, `mainAgentId=${mainAgentId}`);
		}
		const row = await db.inbox.enqueueReply({
			id: replyKey(trigger.id, purpose),
			type: "user",
			origin: identity.role,
			kind: "notice",
			replyPurpose: purpose,
			dedupeKey: `${purpose}:${trigger.id}`,
			mainAgentId: identity.mainAgentId ?? thread.mainAgentId ?? null,
			projectId: identity.projectId ?? thread.projectId,
			supervisorId: identity.supervisorId ?? null,
			workerId: null,
			triggerId: trigger.id,
			threadId: thread.id,
			ticketId: null,
			message: args.text
		});
		if (identity.role === "manager" && identity.projectId) await triggerRouting.claimForReply(identity.projectId, trigger.id);
		if (row.status === "pending" && thread.kind === "chat" && isChatChannelId(thread.channelId)) {
			if (mentionUserIds.length > 0 || cardMode) await courier.record(thread.channelId, "reply_meta", row.id, {
				...mentionUserIds.length > 0 ? { mentionUserIds } : {},
				...cardMode ? { cardMode } : {}
			});
			chat.getChannel(thread.channelId)?.publish(row.id).catch(() => void 0);
		}
		return replyResponse(refs, row, purpose);
	}
});
const react_channel = defineTool({
	name: "react_channel",
	description: "对聊天渠道的某条触发消息添加轻量表情回应（如 THUMBSUP、OK、DONE、SMILE、HEART），无需发文字刷屏。仅在支持表情回应的渠道（如飞书）生效。",
	parameters: {
		triggerId: {
			type: "string",
			required: true,
			description: "要添加表情回应的触发 id。"
		},
		emojiType: {
			type: "string",
			required: true,
			description: "飞书表情类型编码，如 THUMBSUP、OK、DONE、SMILE、HEART、MUSCLE、APPLAUSE。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "添加结果 JSON。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role !== "reception" && identity.role !== "orchestrator" && identity.role !== "manager") throw new Error("仅前台接待、主编排或项目编排可调用");
		const refs = await references.load(identity);
		const trigger = await db.trigger.findById(refs.resolve("tr", args.triggerId.trim()));
		if (!trigger) throw new Error("触发不存在");
		const thread = await db.thread.findById(trigger.threadId);
		if (!thread || thread.kind !== "chat" || !isChatChannelId(thread.channelId)) throw new Error("仅聊天渠道触发支持表情回应");
		const chatChannel = chat.getChannel(thread.channelId);
		if (!chatChannel?.reactMessage) return JSON.stringify({ status: "unsupported" });
		const messageId = (await courier.state(thread.channelId, "trigger_meta", trigger.id))?.messageId ?? (trigger.ref && trigger.ref !== "passive_batch" ? trigger.ref : void 0);
		if (!messageId) throw new Error("找不到对应的原始消息 ID");
		const reactionId = await chatChannel.reactMessage(messageId, args.emojiType, exec.signal);
		return JSON.stringify({
			status: reactionId ? "reacted" : "ignored",
			...reactionId ? { reactionId } : {}
		});
	}
});
// src/service/thread-context.ts
function canEdit(actor) {
	return actor.role === "orchestrator" || actor.role === "manager";
}
async function requireTicketAccess(actor, ticketId) {
	if (!canEdit(actor)) throw new Error("仅主编排或项目编排可调整关联上下文");
	const ticket = await db.ticket.findById(ticketId);
	if (!ticket) throw new Error("工单不存在");
	if (actor.role === "manager" && ticket.projectId !== actor.projectId) throw new Error("工单不属于当前项目");
	return ticket;
}
async function requireTriggerAccess(actor, triggerId) {
	if (!canEdit(actor)) throw new Error("仅主编排或项目编排可调整关联上下文");
	const trigger = await db.trigger.findById(triggerId);
	if (!trigger) throw new Error("触发不存在");
	if (actor.role === "manager") {
		const primary = await db.thread.findById(trigger.threadId);
		const subscribed = await db.ticketThread.listByThread(trigger.threadId);
		let owned = primary?.projectId === actor.projectId;
		if (!owned) for (const link of subscribed) {
			if (link.relation === "context") continue;
			if ((await db.ticket.findById(link.ticketId))?.projectId === actor.projectId) {
				owned = true;
				break;
			}
		}
		if (!owned) throw new Error("触发不属于当前项目");
	}
	return trigger;
}
async function threadOf(threadId) {
	const thread = await db.thread.findById(threadId);
	if (!thread) throw new Error("话题不存在");
	return thread;
}
const threadContext = defineService({
	async listTriggerContexts(triggerId) {
		const [trigger, contexts] = await Promise.all([db.trigger.findById(triggerId), db.triggerThread.listContextThreads(triggerId)]);
		if (!trigger) return void 0;
		return {
			trigger,
			contexts
		};
	},
	async listTicketContexts(ticketId) {
		const [ticket, contexts] = await Promise.all([db.ticket.findById(ticketId), db.ticketContextThread.listEntries(ticketId)]);
		if (!ticket) return void 0;
		return {
			ticket,
			contexts
		};
	},
	async linkTrigger(actor, triggerId, threadId) {
		const trigger = await requireTriggerAccess(actor, triggerId);
		await threadOf(threadId);
		if (threadId === trigger.threadId) return {
			target: "trigger",
			triggerId,
			threadId,
			relation: "primary",
			linked: false,
			existing: true
		};
		const existing = await db.triggerThread.find(triggerId, threadId);
		if (existing) return {
			target: "trigger",
			triggerId,
			threadId,
			relation: existing.relation,
			linked: false,
			existing: true
		};
		const createdAt = (/* @__PURE__ */ new Date()).toISOString();
		if (!await db.triggerThread.addContext(triggerId, threadId, "correlation", createdAt)) return {
			target: "trigger",
			triggerId,
			threadId,
			relation: (await db.triggerThread.find(triggerId, threadId))?.relation ?? "correlation",
			linked: false,
			existing: true
		};
		return {
			target: "trigger",
			triggerId,
			threadId,
			relation: "correlation",
			linked: true,
			existing: false
		};
	},
	async unlinkTrigger(actor, triggerId, threadId) {
		await requireTriggerAccess(actor, triggerId);
		const existing = await db.triggerThread.find(triggerId, threadId);
		if (existing?.relation === "primary") throw new Error("不能解除触发来源话题");
		if (!existing) return {
			target: "trigger",
			triggerId,
			threadId,
			unlinked: false,
			existing: false
		};
		const unlinked = await db.triggerThread.removeContext(triggerId, threadId);
		return {
			target: "trigger",
			triggerId,
			threadId,
			unlinked,
			existing: !unlinked
		};
	},
	async linkTicket(actor, ticketId, threadId) {
		await requireTicketAccess(actor, ticketId);
		await threadOf(threadId);
		const subscription = (await db.ticketThread.listByTicket(ticketId)).find((link) => link.threadId === threadId);
		if (subscription) return {
			target: "ticket",
			ticketId,
			threadId,
			relation: subscription.relation,
			linked: false,
			existing: true
		};
		if (await db.ticketContextThread.find(ticketId, threadId)) return {
			target: "ticket",
			ticketId,
			threadId,
			relation: "context",
			linked: false,
			existing: true
		};
		if (!await db.ticketContextThread.link(ticketId, threadId, (/* @__PURE__ */ new Date()).toISOString())) return {
			target: "ticket",
			ticketId,
			threadId,
			relation: await db.ticketContextThread.find(ticketId, threadId) ? "context" : "source",
			linked: false,
			existing: true
		};
		return {
			target: "ticket",
			ticketId,
			threadId,
			relation: "context",
			linked: true,
			existing: false
		};
	},
	async unlinkTicket(actor, ticketId, threadId) {
		await requireTicketAccess(actor, ticketId);
		if (!await db.ticketContextThread.find(ticketId, threadId)) return {
			target: "ticket",
			ticketId,
			threadId,
			unlinked: false,
			existing: false
		};
		const unlinked = await db.ticketContextThread.unlink(ticketId, threadId);
		return {
			target: "ticket",
			ticketId,
			threadId,
			unlinked,
			existing: !unlinked
		};
	}
});
// src/ai/_shared/tools/context.ts
const link_context_thread = defineTool$1({
	name: "link_context_thread",
	description: "给触发或工单附加已存在的其他话题作为仅上下文参考；不替代来源订阅或票间关联。",
	parameters: {
		triggerId: {
			type: "string",
			description: "要附加上下文的触发（tr: 短 ID）；与 ticketId 二选一。"
		},
		ticketId: {
			type: "string",
			description: "要附加上下文的工单号；与 triggerId 二选一。"
		},
		threadId: {
			type: "string",
			required: true,
			description: "已存在的话题（th: 短 ID）。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "关联结果与是否已存在。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (args.triggerId === void 0 && args.ticketId === void 0) throw new Error("请提供 triggerId 或 ticketId");
		if (args.triggerId !== void 0 && args.ticketId !== void 0) throw new Error("triggerId 与 ticketId 只能提供一项");
		const refs = await references.load(identity);
		const threadId = refs.resolve("th", args.threadId);
		return shortJson(refs, args.triggerId !== void 0 ? await threadContext.linkTrigger(identity, refs.resolve("tr", args.triggerId), threadId) : await threadContext.linkTicket(identity, args.ticketId, threadId));
	}
});
const unlink_context_thread = defineTool$1({
	name: "unlink_context_thread",
	description: "解除触发或工单上的仅上下文关联。",
	parameters: {
		triggerId: {
			type: "string",
			description: "要解除上下文的触发（tr: 短 ID）；与 ticketId 二选一。"
		},
		ticketId: {
			type: "string",
			description: "要解除上下文的工单号；与 triggerId 二选一。"
		},
		threadId: {
			type: "string",
			required: true,
			description: "要解除关联的上下文话题（th: 短 ID）。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "解除结果。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (args.triggerId === void 0 && args.ticketId === void 0) throw new Error("请提供 triggerId 或 ticketId");
		if (args.triggerId !== void 0 && args.ticketId !== void 0) throw new Error("triggerId 与 ticketId 只能提供一项");
		const refs = await references.load(identity);
		const threadId = refs.resolve("th", args.threadId);
		return shortJson(refs, args.triggerId !== void 0 ? await threadContext.unlinkTrigger(identity, refs.resolve("tr", args.triggerId), threadId) : await threadContext.unlinkTicket(identity, args.ticketId, threadId));
	}
});
// src/ai/_shared/tools/mailbox.output.ts
const SUMMARY_LIMIT = 120;
function actorOf(message) {
	return message.trigger?.actorName ?? message.origin ?? "unknown";
}
function summaryOf(message) {
	const body = message.message ?? "";
	const title = message.title?.trim();
	return excerpt(message.origin !== "channel" && title && title !== body ? `${title}: ${body}` : body, SUMMARY_LIMIT);
}
function messageStatus(message) {
	if (message.status === "stalled") {
		if (message.doneAt) return "done";
		return message.deliveryError ? `stalled:${message.deliveryError}` : "stalled";
	}
	if (message.status === "pending" && message.deliveryState === "failed") {
		if (!message.nextRetryAt) return message.deliveryError ? `stalled:${message.deliveryError}` : "stalled";
		return message.deliveryError ? `retrying:${message.deliveryError}` : "retrying";
	}
	return message.status ?? null;
}
function groupKey(message) {
	return `${message.threadId ?? ""}|${message.thread?.projectId ?? message.projectId ?? ""}`;
}
function groupHeader(message) {
	const thread = message.thread;
	const projectId = thread?.projectId ?? message.projectId ?? null;
	if (!thread) return line(`project=${projectId ?? "null"}`, "thread=null");
	return line(`thread=${message.threadId ?? "null"}`, `thread.kind=${thread.kind}`, `channel=${thread.channelId}`, `thread.project=${projectId ?? "null"}`, thread.triage ? `triage=${thread.triage}` : void 0, thread.title ? `title=${field(thread.title)}` : void 0, thread.repository ? `repository=${thread.repository}` : void 0);
}
function renderSelected(message) {
	const trigger = message.trigger;
	const header = line(message.id, `kind=${message.kind}`, `status=${message.status ?? "null"}`, `ticketId=${message.ticketId ?? "null"}`, message.title ? `title=${field(message.title)}` : void 0);
	const authority = line(`actor=${field(trigger?.actorName ?? message.origin ?? null)}`, `human=${trigger?.human ?? "null"}`, `mentioned=${trigger?.mentioned ?? "null"}`, `senderRole=${trigger?.senderRole ?? "null"}`, `strength=${trigger?.strength ?? "null"}`, `canDispatch=${trigger?.canDispatch ?? "null"}`);
	const refs = line(`triggerId=${message.triggerId ?? "null"}`, `thread=${message.threadId ?? "null"}`, `project=${message.projectId ?? "null"}`);
	const threadLine = message.thread ? line(`thread=${message.threadId ?? "null"}`, `thread.kind=${message.thread.kind}`, `channel=${message.thread.channelId}`, `thread.project=${message.thread.projectId ?? "null"}`, message.thread.title ? `title=${field(message.thread.title)}` : void 0, message.thread.repository ? `repository=${message.thread.repository}` : void 0) : void 0;
	const delivery = line(message.deliveryState ? `deliveryState=${message.deliveryState}` : void 0, message.deliveryError ? `deliveryError=${message.deliveryError}` : void 0, message.nextRetryAt ? `nextRetryAt=${message.nextRetryAt}` : void 0, message.closedReason ? `closedReason=${message.closedReason}` : void 0);
	const authorization = message.authorization ? line(`authorization=${message.authorization.state}`, `basis=${message.authorization.basis}`, message.authorization.reason ? `reason=${field(message.authorization.reason)}` : void 0, message.authorization.recheckedAt ? `recheckedAt=${message.authorization.recheckedAt}` : void 0) : void 0;
	const followup = message.followup ? `followup: ${formatFollowup(message.followup)}` : void 0;
	const contexts = (message.contexts ?? []).map((context) => line(`context=${context.relation}`, `via=${context.via}`, `thread=${context.thread.id}`, context.thread.kind ? `kind=${context.thread.kind}` : void 0, context.thread.title ? `title=${field(context.thread.title)}` : void 0));
	return [
		header,
		authority,
		refs,
		threadLine,
		delivery || void 0,
		authorization,
		followup,
		...contexts,
		"message:",
		message.message ?? ""
	].filter((part) => part !== void 0).join("\n");
}
function authorizationOf(message) {
	if (!message.authorization) return null;
	return line(`${message.authorization.state}:${message.authorization.basis}`, message.authorization.reason ? field(message.authorization.reason) : void 0);
}
function contextsOf(message) {
	if (!message.contexts?.length) return null;
	return message.contexts.map((context) => `${context.relation}@${context.thread.id}`).join(",");
}
function formatMailbox(refs, mailbox, options = {}) {
	const view = shortenValue(refs, mailbox);
	const messages = view.messages ?? [];
	const lines = [];
	const count = options.selected ? `selected=${messages.length}` : messages.length !== (view.pendingCount ?? messages.length) ? `pending=${view.pendingCount ?? messages.length} · listed=${messages.length}` : `pending=${view.pendingCount ?? messages.length}`;
	lines.push(line(`role=${view.role ?? "null"}`, count));
	if (view.projects?.length) lines.push(toon({ projects: view.projects.map((project) => ({
		id: project.id,
		name: project.name,
		repository: project.repository ?? null,
		directory: project.directory ?? null,
		remoteUrl: project.remoteUrl ?? null
	})) }));
	if (view.missing?.length) lines.push(`missing=${view.missing.join(",")}`);
	if (options.selected) {
		for (const message of messages) lines.push(renderSelected(message));
		return lines.join("\n");
	}
	const groups = /* @__PURE__ */ new Map();
	for (const message of messages) {
		const key = groupKey(message);
		const group = groups.get(key);
		if (group) group.push(message);
		else groups.set(key, [message]);
	}
	const truncated = [];
	for (const group of groups.values()) {
		lines.push(groupHeader(group[0]));
		const channelMessages = group.filter((message) => message.origin === "channel");
		const internalMessages = group.filter((message) => message.origin !== "channel");
		if (channelMessages.length) {
			const channelTickets = channelMessages.some((message) => message.ticketId);
			const channelKinds = channelMessages.some((message) => message.kind !== "trigger");
			const channelAuth = channelMessages.some((message) => message.authorization);
			const channelFollowup = channelMessages.some((message) => message.followup);
			const channelContexts = channelMessages.some((message) => message.contexts?.length);
			lines.push(toon({ messages: channelMessages.map((message) => {
				const summary = summaryOf(message);
				if (summary.endsWith("…")) truncated.push(message.id);
				const status = messageStatus(message);
				return {
					id: message.id,
					...channelKinds ? { kind: message.kind } : {},
					...channelTickets ? { ticketId: message.ticketId ?? null } : {},
					triggerId: message.triggerId ?? null,
					actor: actorOf(message),
					human: message.trigger?.human ?? null,
					senderRole: message.trigger?.senderRole ?? null,
					strength: message.trigger?.strength ?? null,
					canDispatch: message.trigger?.canDispatch ?? null,
					status,
					...channelAuth ? { authorization: authorizationOf(message) } : {},
					...channelFollowup ? { followup: message.followup ? formatFollowup(message.followup) : null } : {},
					...channelContexts ? { contexts: contextsOf(message) } : {},
					text: summary
				};
			}) }));
		}
		if (internalMessages.length) {
			const internalAuth = internalMessages.some((message) => message.authorization);
			const internalFollowup = internalMessages.some((message) => message.followup);
			const internalContexts = internalMessages.some((message) => message.contexts?.length);
			lines.push(toon({ mail: internalMessages.map((message) => {
				const summary = summaryOf(message);
				if (summary.endsWith("…")) truncated.push(message.id);
				const status = messageStatus(message);
				return {
					id: message.id,
					kind: message.kind,
					ticketId: message.ticketId ?? null,
					actor: actorOf(message),
					status,
					...internalAuth ? { authorization: authorizationOf(message) } : {},
					...internalFollowup ? { followup: message.followup ? formatFollowup(message.followup) : null } : {},
					...internalContexts ? { contexts: contextsOf(message) } : {},
					text: summary
				};
			}) }));
		}
	}
	if (truncated.length) {
		const ids = truncated.slice(0, 8);
		lines.push(`原文：read_mailbox {"ids":[${ids.map((id) => JSON.stringify(id)).join(",")}]}${truncated.length > ids.length ? " …" : ""}`);
	}
	return lines.join("\n");
}
// src/ai/_shared/tools/inbox.ts
async function mailRefs(sessionId) {
	const identity = await session.resolve(sessionId);
	if (!identity || identity.role === "worker") throw new Error("当前会话没有收件箱");
	return references.load(identity);
}
const inbox_list = defineTool({
	name: "inbox_list",
	description: "读取当前角色未处理邮件，默认返回摘要；detail=true 返回完整 JSON。读取只标已读，不会完成邮件。",
	parameters: { detail: {
		type: "boolean",
		description: "true 返回邮件详情；默认返回摘要。"
	} },
	output: {
		schema: {
			type: "string",
			description: "未处理邮件摘要或完整 JSON。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const id = exec.agent?.session.id ?? "";
		const refs = await mailRefs(id);
		const mailbox = await inbox.read(id);
		if (args.detail) return shortJson(refs, mailbox.messages, "i");
		return toon({ messages: shortenValue(refs, mailbox.messages.map((row) => {
			const summary = row.title ?? row.message.split("\n")[0];
			return {
				id: row.id,
				kind: row.kind,
				summary: (row.origin === "channel" ? summary : refs.text(summary)).slice(0, 120),
				...row.followup ? { followup: row.followup } : {}
			};
		}), "i") });
	}
});
const read_mailbox = defineTool({
	name: "read_mailbox",
	description: "读取当前角色未处理邮件和投递失败的回复。默认按项目/话题分组返回精简摘要，传 ids 返回所选邮件完整正文，response_format=detailed 返回完整 JSON。渠道邮件带 trigger（聊天权限 senderRole、permission、canReadRepo、canPropose、canDispatch）及 thread（channelId、triage、project、repository）。原文足够时可直接接话；需要渠道资料、群项目或历史消息时用 read_channel。strength=inferred 只是候选，strength=self 是你自己开的 issue。读取标为已读，处理完用 inbox_kill，ask 按当前角色协议作答。",
	parameters: {
		ids: {
			type: "array",
			items: { type: "string" },
			description: "只读取这些邮件 id；省略则读取全部未处理邮件。"
		},
		response_format: responseFormat
	},
	output: {
		schema: {
			type: "string",
			description: "邮件摘要、所选邮件正文或完整 JSON。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const id = exec.agent?.session.id ?? "";
		const refs = await mailRefs(id);
		const ids = args.ids?.map((value) => refs.resolve("i", value));
		const mailbox = await inbox.read(id, ids);
		const chatThreadIds = new Set(mailbox.messages.filter((message) => message.thread?.kind === "chat" && message.threadId).map((message) => message.threadId));
		for (const threadId of chatThreadIds) await markThread(exec, threadId);
		if ("missing" in mailbox && args.ids) {
			const missing = new Set(mailbox.missing);
			mailbox.missing = args.ids.filter((value) => missing.has(refs.resolve("i", value)));
		}
		if (wantsDetailed(args.response_format)) return shortJson(refs, mailbox);
		return formatMailbox(refs, mailbox, { selected: Boolean(args.ids?.length) });
	}
});
const inbox_kill = defineTool({
	name: "inbox_kill",
	description: "将自己的邮件显式标为 done；未回答的 ask 不能跳过。",
	parameters: { ids: {
		type: "array",
		items: { type: "string" },
		required: true,
		description: "已处理邮件的 id。"
	} },
	output: {
		schema: {
			type: "string",
			description: "单行回执：done=完成数。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const id = exec.agent?.session.id ?? "";
		const refs = await mailRefs(id);
		return `done=${await inbox.complete(id, args.ids.map((value) => refs.resolve("i", value)))}`;
	}
});
// src/ai/_shared/tools/routing.ts
const hand_back_trigger = defineTool({
	name: "hand_back_trigger",
	description: "把不属于本票范围或属于别票的订阅触发交回主编排重新评估。只对已经投递给本票的人发触发有效；本票保持订阅，同一票同一触发只需交回一次。交回后不要继续处理这条消息。",
	parameters: {
		triggerId: {
			type: "string",
			required: true,
			description: "要交回的触发，使用邮件或工具返回的 tr: 短 ID。"
		},
		ticketId: {
			type: "string",
			description: "项目编排调用时必填，指定做出判断的票；Worker 调用时省略，固定为本票。"
		},
		reason: {
			type: "string",
			required: true,
			description: "一句话说明为什么不属于本票，或应该由哪张票处理；会随重评候选交给主编排。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "单行回执：是否交回、是否排队重评及仍占有该触发的票。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		let ticketId;
		if (identity.role === "manager" && identity.projectId) {
			if (!args.ticketId) throw new Error("项目编排交回触发时必须指定 ticketId");
			const ticket = await db.ticket.findById(args.ticketId);
			if (!ticket || ticket.projectId !== identity.projectId) throw new Error("工单不存在或不属于当前项目");
			ticketId = ticket.id;
		} else if (identity.role === "worker" && identity.ticketId && identity.workerId) {
			if (args.ticketId && args.ticketId !== identity.ticketId) throw new Error("Worker 只能交回本票的触发");
			const worker = await db.worker.findById(identity.workerId);
			if (!worker || worker.status === "ended") throw new Error("Worker 已结束");
			ticketId = identity.ticketId;
		} else throw new Error("仅项目编排或 Worker 可以交回触发");
		const refs = await references.load(identity);
		const triggerId = refs.resolve("tr", args.triggerId);
		const result = await triggerRouting.handback(ticketId, triggerId, args.reason, { role: identity.role === "worker" ? "worker" : "manager" });
		const owners = result.owners.length ? result.owners.join(",") : "none";
		if (result.alreadyHandedBack) return `already_handed_back ${ticketId} · ${refs.short("tr", triggerId)} · queued=false · owners=${owners}`;
		return `handed_back ${ticketId} · ${refs.short("tr", triggerId)} · queued=${result.queued} · owners=${owners}`;
	}
});
// src/ai/manager/tools/communicate.ts
const report$2 = defineTool({
	name: "report",
	description: "向上级报事实：状态 + 一句话摘要。发完继续，不等答复。",
	parameters: {
		state: {
			type: "string",
			enum: [
				"progress",
				"ready",
				"failed",
				"dropped"
			],
			required: true,
			description: "progress 在跑 / ready 干完了 / failed 失败了 / dropped 不用做了。"
		},
		summary: {
			type: "string",
			required: true,
			description: "一句话摘要。给机器和面板看，短。"
		},
		supervisorId: {
			type: "string",
			description: "本票在某个 Supervisor 下且进入终态时必须带，否则那边一直等。不带则报给主编排。"
		},
		ticketId: {
			type: "string",
			description: "只做溯源，写进 Inbox.ticketId，不参与路由。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "单行回执：已记录状态，可带票号。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role !== "manager" || !identity.projectId) throw new Error("仅项目编排可调用");
		if (args.ticketId) {
			const ticket = await db.ticket.findById(args.ticketId);
			if (!ticket || ticket.projectId !== identity.projectId) throw new Error("工单不属于当前项目");
		}
		const refs = await references.load(identity);
		const supervisorId = args.supervisorId && refs.resolve("sv", args.supervisorId);
		if (supervisorId && !await db.supervisor.findById(supervisorId)) throw new Error("Supervisor 不存在");
		await db.inbox.enqueue({
			type: supervisorId ? "supervisor" : "orchestrator",
			projectId: identity.projectId,
			supervisorId: supervisorId ?? null,
			origin: "manager",
			kind: "ticket",
			ticketId: args.ticketId ?? null,
			title: args.state,
			message: args.summary
		});
		return `recorded${args.ticketId ? ` ${args.ticketId}` : ""} · ${args.state}`;
	}
});
const ask$2 = defineTool({
	name: "ask",
	description: "向上级提问。发完这条工作线停下，答案到了会被 prompt 回来；会话本身继续处理别的票。",
	parameters: {
		question: {
			type: "string",
			required: true,
			description: "要上级回答的问题，一句话说清。"
		},
		supervisorId: {
			type: "string",
			description: "本票在某个 Supervisor 下时，问题直接进它，不再绕主编排。"
		},
		ticketId: {
			type: "string",
			description: "只做溯源，写进 Inbox.ticketId，不参与路由。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "单行回执：已排队 ask 的短 id 与去向。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role !== "manager" || !identity.projectId) throw new Error("仅项目编排可调用");
		if (args.ticketId) await db.ticket.requireOpen(args.ticketId, identity.projectId);
		const refs = await references.load(identity);
		const supervisorId = args.supervisorId && refs.resolve("sv", args.supervisorId);
		if (supervisorId && (await db.supervisor.findById(supervisorId))?.status !== "active") throw new Error("Supervisor 不存在或已关闭");
		const row = await db.inbox.enqueueAsk({
			type: supervisorId ? "supervisor" : "orchestrator",
			projectId: identity.projectId,
			supervisorId: supervisorId ?? null,
			origin: "manager",
			kind: "ask",
			ticketId: args.ticketId ?? null,
			message: args.question
		});
		return `queued ask ${refs.short("i", row.id)} → ${supervisorId ? "supervisor" : "orchestrator"}`;
	}
});
const escalate = defineTool({
	name: "escalate",
	description: "把一条已有的 ask 原样上交：问题文本不改，就地改 type 换处理者。",
	parameters: { askId: {
		type: "string",
		required: true,
		description: "要上交的那条 ask 的 Inbox id。"
	} },
	output: {
		schema: {
			type: "string",
			description: "单行回执：上交后的 ask 短 id 与处理者。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role !== "manager" || !identity.projectId) throw new Error("仅项目编排可调用");
		const refs = await references.load(identity);
		const row = await db.inbox.escalateScoped(refs.resolve("i", args.askId), {
			type: "manager",
			projectId: identity.projectId
		}, (/* @__PURE__ */ new Date()).toISOString());
		return `escalated ${refs.short("i", row.id)} → ${row.supervisorId ? "supervisor" : "orchestrator"}`;
	}
});
// src/ai/manager/tools/supervisor.ts
const supervisor_list$1 = defineTool({
	name: "supervisor_list",
	description: "看 Supervisor：本项目相关的给明细，其余只给数量。",
	parameters: { status: {
		type: "string",
		enum: ["active", "closed"],
		description: "只看在协调中的或已收工的；省略表示只看 active。"
	} },
	output: {
		schema: {
			type: "string",
			description: "本项目那一张展开全部字段；其他 Supervisor 只给条数。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role !== "manager" || !identity.projectId) throw new Error("仅项目编排可调用");
		const rows = await db.supervisor.listByStatus(args.status ?? "active");
		const result = [];
		let others = 0;
		for (const row of rows) {
			const tickets = await Promise.all((await db.supervisorTicket.listBySupervisor(row.id)).map((link) => db.ticket.findById(link.ticketId)));
			if (tickets.some((ticket) => ticket?.projectId === identity.projectId)) result.push({
				...row,
				tickets
			});
			else others++;
		}
		return shortJson(await references.load(identity), {
			supervisors: result,
			others
		});
	}
});
// src/ai/_shared/tools/receipts.ts
function list(values) {
	return `[${(values ?? []).join(",")}]`;
}
function errorsOf(refs, errors) {
	return (errors ?? []).map((error) => ({
		...error,
		reason: refs.text(error.reason)
	}));
}
function formatTicketCreated(refs, result) {
	if (!result.id) {
		const lines = [`not_created · issueRefs=${list(result.issueRefs)}`];
		const errors = errorsOf(refs, result.errors);
		lines.push(errors.length ? toon({ errors }) : "errors=none");
		return lines.join("\n");
	}
	const projectId = result.projectId ? refs.short("p", result.projectId) : "null";
	const lines = [`created ${result.id} · project=${projectId}`, `issueRefs=${list(result.issueRefs)} · added=${list(result.added)} · removed=${list(result.removed)} · unchanged=${list(result.unchanged)} · errors=${result.errors?.length ?? 0}`];
	const errors = errorsOf(refs, result.errors);
	if (errors.length) lines.push(toon({ errors }));
	if (result.warning) lines.push(`warning: ${refs.text(result.warning)}`);
	return lines.join("\n");
}
function formatTicketChange(refs, action, result) {
	const ticketId = result.ticketId ?? "null";
	const errors = errorsOf(refs, result.errors);
	const verb = action === "unlink" ? errors.length ? "unlink_failed" : "unlinked" : errors.length ? "attach_failed" : "attached";
	const flags = [
		result.linked !== void 0 ? `linked=${result.linked}` : void 0,
		result.existing !== void 0 ? `existing=${result.existing}` : void 0,
		result.unlinked !== void 0 ? `unlinked=${result.unlinked}` : void 0,
		result.triggerId !== void 0 ? `trigger=${refs.short("tr", result.triggerId)}` : void 0,
		result.reopened !== void 0 ? `reopened=${result.reopened}` : void 0
	].filter(Boolean);
	const lines = [`${verb} ${ticketId}${flags.length ? ` · ${flags.join(" · ")}` : ""}`, `issueRefs=${list(result.issueRefs)} · added=${list(result.added)} · removed=${list(result.removed)} · unchanged=${list(result.unchanged)} · errors=${errors.length}`];
	if (errors.length) lines.push(toon({ errors }));
	return lines.join("\n");
}
function formatTicketList(refs, rows) {
	const view = shortenValue(refs, rows);
	const followupsOf = (row) => {
		const entries = row.followups;
		if (!Array.isArray(entries) || !entries.length) return null;
		return entries.map((entry) => {
			const item = entry;
			return line(`trigger=${item.triggerId ?? "null"}`, `thread=${item.threadId ?? "null"}`, formatFollowup(item));
		}).join("; ");
	};
	const hasFollowups = view.some((row) => Array.isArray(row.followups) && row.followups.length > 0);
	const lines = [toon({ tickets: view.map((row) => ({
		id: row.id,
		projectId: row.projectId ?? null,
		title: row.title ?? null,
		status: row.status ?? null,
		prState: row.prState ?? null,
		ciState: row.ciState ?? null,
		paused: Boolean(row.paused),
		attention: Boolean(row.attention),
		...hasFollowups ? { followups: followupsOf(row) } : {}
	})) })];
	for (const row of view) if (row.prepareError) lines.push(`blocked ${row.id}: prepareError=${row.prepareError}`);
	return lines.join("\n");
}
// src/ai/manager/tools/ticket.ts
const list_ticket$2 = defineTool({
	name: "list_ticket",
	description: "列本项目的任务。判重时必看。",
	parameters: {
		status: {
			type: "string",
			enum: [
				"queued",
				"running",
				"idle",
				"review",
				"done",
				"completed",
				"cancelled"
			],
			description: "只看某个状态；省略表示不含已终态的票。"
		},
		attentionOnly: {
			type: "boolean",
			description: "true 时只返回存在指向它的 pending ask 的票。"
		},
		response_format: responseFormat
	},
	output: {
		schema: {
			type: "string",
			description: "任务列表；detailed 返回完整 JSON。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role !== "manager" || !identity.projectId) throw new Error("仅项目编排可调用");
		const refs = await references.load(identity);
		const tickets = await db.ticket.listFiltered({
			...args.status !== void 0 ? { status: args.status } : {},
			...args.attentionOnly !== void 0 ? { attentionOnly: args.attentionOnly } : {},
			projectId: identity.projectId
		});
		const rows = await Promise.all(tickets.map(async (ticket) => ({
			...ticket,
			followups: await triggerRouting.ticketFollowupsCompact(ticket.id)
		})));
		if (wantsDetailed(args.response_format)) return shortJson(refs, rows);
		return formatTicketList(refs, rows);
	}
});
const link_ticket$1 = defineTool({
	name: "link_ticket",
	description: "建一张工单到另一张工单的关联。限本项目；跨项目依赖由 Supervisor 的 link_dependency 记。",
	parameters: {
		ticketId: {
			type: "string",
			required: true,
			description: "发起关联的票，必须是本项目的。"
		},
		relatedId: {
			type: "string",
			required: true,
			description: "被指向的那张票。"
		},
		kind: {
			type: "string",
			enum: ["depends", "relates"],
			required: true,
			description: "depends 前置依赖：relatedId 没做完，ticketId 停在 queued。relates 只是相关，谁都不等谁。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "单行回执：两张票的关联关系。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (identity?.role !== "manager" || !identity.projectId) throw new Error("仅项目编排可调用");
		const ticket = await db.ticket.requireOpen(args.ticketId, identity.projectId);
		const related = await db.ticket.findById(args.relatedId);
		if (!related || related.projectId !== identity.projectId) throw new Error("跨项目关联应由 Supervisor 处理");
		if (ticket.id === related.id) throw new Error("工单不能关联自己");
		await db.ticketLink.link(ticket.id, related.id, args.kind, (/* @__PURE__ */ new Date()).toISOString());
		if (args.kind === "depends" && ![
			"done",
			"completed",
			"cancelled"
		].includes(related.status)) await db.ticket.setOpenStatus(ticket.id, "queued", (/* @__PURE__ */ new Date()).toISOString());
		return `linked ${ticket.id} -[${args.kind}]-> ${related.id}`;
	}
});
const stop_ticket = defineTool({
	name: "stop_ticket",
	description: "按人的明确要求结单为 cancelled。必须绑一条 human=true 的触发 —— 停止是人的决定，不是编排的判断。",
	parameters: {
		ticketId: {
			type: "string",
			required: true,
			description: "要停的票。"
		},
		triggerId: {
			type: "string",
			required: true,
			description: "人说停的那条触发。必须是 human=true，否则拒绝。"
		},
		reason: {
			type: "string",
			description: "一句话说明为什么停，写进记录。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "单行回执：已取消的票号。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (identity?.role !== "manager" || !identity.projectId) throw new Error("仅项目编排可调用");
		const ticket = await db.ticket.requireOpen(args.ticketId, identity.projectId);
		const refs = await references.load(identity);
		const trigger = await db.trigger.findById(refs.resolve("tr", args.triggerId));
		if (!trigger || trigger.human !== 1) throw new Error("停止工单必须绑定 human=true 的触发");
		if (!(await db.ticketThread.listByTicket(ticket.id)).some((row) => row.threadId === trigger.threadId && row.relation !== "context")) throw new Error("停止触发不属于当前工单来源");
		const now = (/* @__PURE__ */ new Date()).toISOString();
		await db.ticket.finish(ticket.id, "cancelled", now, now, args.reason ?? "人类要求停止");
		for (const worker of await db.worker.listByTicket(ticket.id)) {
			if (worker.status === "ended") continue;
			if (worker.status === "running") await session.cancel(worker.id).catch(() => void 0);
			await db.worker.end(worker.id, "stopped", (/* @__PURE__ */ new Date()).toISOString());
		}
		await worker$1.archiveSessions(ticket.id);
		for (const link of await db.supervisorTicket.listByTicket(ticket.id)) await db.inbox.enqueue({
			type: "supervisor",
			supervisorId: link.supervisorId,
			projectId: ticket.projectId,
			origin: "manager",
			kind: "ticket",
			ticketId: ticket.id,
			title: "dropped",
			message: args.reason ?? "人类要求停止"
		});
		return `cancelled ${ticket.id}`;
	}
});
const retry_ticket = defineTool({
	name: "retry_ticket",
	description: "重开卡住的票：结束旧 Worker，开一个新的。只对还开着、卡在 failed 的票有效。",
	parameters: { ticketId: {
		type: "string",
		required: true,
		description: "要重开的票。已到终态的票不适用 —— 那张只能由插件在人类消息到达时复活。"
	} },
	output: {
		schema: {
			type: "string",
			description: "单行回执：新 Worker 短 id、票号与状态。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (identity?.role !== "manager" || !identity.projectId) throw new Error("仅项目编排可调用");
		const ticket = await db.ticket.requireOpen(args.ticketId, identity.projectId);
		const old = (await db.worker.listByTicket(ticket.id)).at(-1);
		if (!old || old.reportState !== "failed") throw new Error("只允许重试 failed Worker");
		const decision = await authorization.recheck(ticket.id);
		if (!decision.allowed) throw new Error(authorizationDenialMessage(ticket.id, decision.reason));
		const refs = await references.load(identity);
		if (old.status === "running") await session.cancel(old.id);
		await db.worker.end(old.id, "restarted", (/* @__PURE__ */ new Date()).toISOString());
		const priority = await worker$1.queuePriority(ticket.id);
		const worker = await db.worker.queue(ticket.id, identity.projectId, old.branch ?? void 0, false, priority);
		if (old.branch && old.worktree) await db.worker.update(worker.id, {
			branch: old.branch,
			worktree: old.worktree
		});
		await worker$1.reconcile();
		const created = await db.worker.findById(worker.id);
		if (!created) throw new Error("Worker 不存在");
		return `retried worker=${refs.short("s", created.id)} · ${created.ticketId} · status=${created.status}`;
	}
});
// src/ai/manager/tools/worker.ts
const create_worker = defineTool({
	name: "create_worker",
	description: "给本项目的一张票开 Worker；人工触发或人工跟进的任务优先派工，其余并发满了就留在 queued。",
	parameters: {
		ticketId: {
			type: "string",
			required: true,
			description: "要开跑的票，必须是本项目的。"
		},
		worktree: {
			type: "boolean",
			description: "默认 true，使用独立工作树。发布版本或用户明确要求直接推送当前分支时可传 false，直接使用项目目录，不建树、不切分支。"
		},
		branch: {
			type: "string",
			description: "使用独立工作树时必填，传英文短语，自动加 dsh/ 前缀。worktree 为 false 时不传。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "单行回执：Worker 短 id、票号、状态与分支。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (identity?.role !== "manager" || !identity.projectId) throw new Error("仅项目编排可调用");
		const isolated = args.worktree ?? true;
		const branch = args.branch?.trim();
		if (isolated && !branch) throw new Error("使用独立工作树时必须指定 branch");
		if (!isolated && args.branch !== void 0) throw new Error("worktree 为 false 时使用项目当前分支，不要指定 branch");
		const refs = await references.load(identity);
		const current = await db.ticket.findById(args.ticketId);
		if (current && current.projectId === identity.projectId && ![
			"done",
			"completed",
			"cancelled"
		].includes(current.status)) {
			const decision = await authorization.recheck(current.id);
			if (!decision.allowed) throw new Error(authorizationDenialMessage(current.id, decision.reason));
		}
		const priority = await worker$1.queuePriority(args.ticketId);
		const worker = await db.worker.queue(args.ticketId, identity.projectId, isolated ? `dsh/${branch}` : "", false, priority);
		if (worker.status === "running" && session.isArchived(worker.id)) await db.worker.requeue(worker.id);
		await triggerRouting.claimPendingForTicket(args.ticketId);
		await worker$1.reconcile();
		const result = (await db.worker.listByTicket(args.ticketId)).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)).at(-1) ?? await db.worker.findById(worker.id);
		if (!result) throw new Error("Worker 不存在");
		const resultBranch = result.branch === "" ? null : result.branch;
		return `created worker=${refs.short("s", result.id)} · ${result.ticketId} · status=${result.status} · branch=${resultBranch ?? "null"}`;
	}
});
const send = defineTool({
	name: "send",
	description: "直接把消息交给 Worker，跳过业务排队；这一轮已结束、会话还在时会把它重新拉起来。只有需要立刻止损才用 interrupt。Worker 没有收件箱。票已结束不拦，Worker 还活着就能收到。",
	parameters: {
		workerId: {
			type: "string",
			required: true,
			description: "目标 Worker。"
		},
		text: {
			type: "string",
			required: true,
			description: "要说的话。"
		},
		mode: {
			type: "string",
			enum: [
				"queue",
				"interrupt",
				"reply"
			],
			required: true,
			description: "queue 在 Worker 运行中 steer 到最近一步，空闲时开新回合；interrupt 中止当前回合再 steer；reply 回答它的 ask，投递规则同 queue。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "单行回执：消息已入队，或 ask 答案已入队等待投递。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (identity?.role !== "manager" || !identity.projectId) throw new Error("仅项目编排可调用");
		const refs = await references.load(identity);
		const worker = await db.worker.findById(refs.resolve("s", args.workerId));
		if (!worker) throw new Error("Worker 不存在");
		const ticket = await db.ticket.findById(worker.ticketId);
		if (!ticket || ticket.projectId !== identity.projectId) throw new Error("Worker 不属于当前项目");
		if (args.mode === "reply") {
			const asks = (await db.inbox.listByTicket(ticket.id)).filter((row) => row.workerId === worker.id && isOpenAsk(row));
			if (asks.length !== 1 || !db.inbox.owns(asks[0], {
				type: "manager",
				projectId: identity.projectId
			})) throw new Error("reply 必须唯一对应当前项目编排待答的 ask");
			await db.inbox.answerScoped(asks[0].id, args.text, {
				type: "manager",
				projectId: identity.projectId
			}, (/* @__PURE__ */ new Date()).toISOString());
			return `answered ${refs.short("i", asks[0].id)} · done · delivery=queued`;
		}
		if (worker.status === "queued") throw new Error("Worker 还在排队，派工完成后再发送");
		const human = await worker$1.queuePriority(ticket.id) === "human";
		if (human && worker.priority !== "human") await db.worker.setPriority(worker.id, "human");
		const decision = await authorization.recheck(ticket.id);
		if (!decision.allowed) throw new Error(authorizationDenialMessage(ticket.id, decision.reason));
		if (!await session.resolve(worker.id)) throw new Error("Worker 会话已归档或日志缺失，不能直接发送");
		if (worker.status === "ended") {
			if (!await worker$1.resume(worker.id, (/* @__PURE__ */ new Date()).toISOString(), human ? { priority: "human" } : {})) throw new Error("Worker 槽位已满，暂时无法直接发送，请稍后重试或改为排队派工");
		}
		await session.activate(worker.id);
		await db.worker.resume(worker.id, (/* @__PURE__ */ new Date()).toISOString());
		await session.send(worker.id, refs.text(args.text), args.mode === "interrupt" ? "interrupt" : "wake");
		await db.worker.resume(worker.id, (/* @__PURE__ */ new Date()).toISOString());
		await triggerRouting.claimPendingForTicket(ticket.id);
		return `queued worker=${refs.short("s", worker.id)} · mode=${args.mode}`;
	}
});
const view = defineTool({
	name: "view",
	description: "读 Worker 会话正文，分片返回。这不是 report —— report 是结构化状态通道。",
	parameters: {
		workerId: {
			type: "string",
			required: true,
			description: "要读的 Worker。"
		},
		offset: {
			type: "integer",
			description: "从上次的 next_offset 续读；0 表示从头读。"
		},
		response_format: responseFormat
	},
	output: {
		schema: {
			type: "string",
			description: "会话正文分片与 next_offset；detailed 返回完整 JSON。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (identity?.role !== "manager" || !identity.projectId) throw new Error("仅项目编排可调用");
		const refs = await references.load(identity);
		const worker = await db.worker.findById(refs.resolve("s", args.workerId));
		if (!worker || (await db.ticket.findById(worker.ticketId))?.projectId !== identity.projectId) throw new Error("Worker 不属于当前项目");
		if (args.offset !== void 0 && (!Number.isInteger(args.offset) || args.offset < 0)) throw new Error("offset 必须是非负整数");
		const page = await session.view(worker.id, args.offset);
		if (wantsDetailed(args.response_format)) return shortJson(refs, page);
		return `${refs.text(page.text)}\nnext_offset=${page.next_offset === null ? "null" : page.next_offset}`;
	}
});
const cancel = defineTool({
	name: "cancel",
	description: "中断 Worker 当前回合：那一次回合作废，会话不结束，之后还能用 send 继续。票已结束也能停，只看 Worker 是否还活着。",
	parameters: {
		workerId: {
			type: "string",
			required: true,
			description: "要中止的 Worker。"
		},
		keepInbox: {
			type: "boolean",
			description: "true 保留官方 Agent 尚未接收的输入；省略则清除。不涉及业务收件箱。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "单行回执：取消已受理的 Worker 短 id。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (identity?.role !== "manager" || !identity.projectId) throw new Error("仅项目编排可调用");
		const refs = await references.load(identity);
		const worker = await db.worker.findById(refs.resolve("s", args.workerId));
		if (!worker) throw new Error("Worker 不存在");
		const ticket = await db.ticket.findById(worker.ticketId);
		if (!ticket || ticket.projectId !== identity.projectId) throw new Error("Worker 不属于当前项目");
		if (worker.status === "ended") throw new Error("Worker 已结束");
		await session.cancel(worker.id, args.keepInbox);
		return `accepted worker=${refs.short("s", worker.id)} · cancelled`;
	}
});
const list_worker = defineTool({
	name: "list_worker",
	description: "列出本项目还能接消息的 Worker 和当前回合状态。running 表示正在跑；inactive 表示没有回合在跑，可以 send 继续。会话已归档的不会列出。",
	parameters: { response_format: responseFormat },
	output: {
		schema: {
			type: "string",
			description: "Worker 列表；detailed 返回完整 JSON。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (identity?.role !== "manager" || !identity.projectId) throw new Error("仅项目编排可调用");
		const rows = [];
		for (const ticket of await db.ticket.listByProject(identity.projectId)) {
			if ([
				"done",
				"completed",
				"cancelled"
			].includes(ticket.status)) continue;
			for (const worker of await db.worker.listByTicket(ticket.id)) {
				if (!await session.resolve(worker.id)) continue;
				const agent = await session.lookup(worker.id);
				rows.push({
					id: worker.id,
					ticketId: ticket.id,
					title: ticket.title,
					status: agent?.status === "running" ? "running" : "inactive"
				});
			}
		}
		const refs = await references.load(identity);
		if (wantsDetailed(args.response_format)) return shortJson(refs, rows, "s");
		return toon({ workers: shortenValue(refs, rows, "s") });
	}
});
// src/ai/preset.ts
function definePreset(definition) {
	const { tools, ...preset } = definition;
	return {
		tools: tools ?? [],
		preset: {
			...preset,
			plugins: [preset.instruction && {
				id: "persona",
				name: "@deepseek-ai/dsh-persona",
				config: { prefix: preset.instruction }
			}, ...preset.plugins ?? []].filter(Boolean)
		}
	};
}
// src/service/skill.ts
const ROLE_SKILL_DIRS = {
	manager: "skills-manager",
	worker: "skills-worker"
};
const skill = defineService({
	roots(role) {
		const directory = role ? ROLE_SKILL_DIRS[role] : "skills";
		return [join(packageRoot(), "assets", directory)].filter((path) => existsSync(path));
	},
	async install(ctx) {
		const roots = skill.roots().map((root) => join(root, "supermesh"));
		if (!roots.length) return () => void 0;
		const fiber = ctx.plugin(await import("@deepseek-ai/dsh-skill-filesystem"), {
			providerName: "supermesh",
			includeDefaultRoots: false,
			customSkillDirs: roots
		});
		await fiber.await();
		return () => fiber.dispose();
	},
	async installChannels(ctx, authorized) {
		const roots = skill.roots().flatMap((root) => readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory() && entry.name.startsWith("supermesh-channel-")).map((entry) => join(root, entry.name)));
		const { FileSystemSkillProvider } = await import("@deepseek-ai/dsh-skill-filesystem");
		const fiber = ctx.plugin({
			name: "supermesh-channel-skills",
			inject: ["skills"],
			apply(scope) {
				scope.skills.registerProvider((control) => {
					const files = new FileSystemSkillProvider(scope, control, {
						providerName: "supermesh-channels",
						includeDefaultRoots: false,
						customSkillDirs: roots,
						watch: false
					});
					return {
						name: files.name,
						list: async (options) => await authorized() ? files.list(options) : [],
						get: async (candidate, options) => await authorized() ? files.get(candidate, options) : void 0
					};
				});
			}
		});
		await fiber.await();
		return () => fiber.dispose();
	},
	async installRole(ctx, role) {
		const roots = skill.roots(role);
		if (!roots.length) return () => void 0;
		const fiber = ctx.plugin(await import("@deepseek-ai/dsh-skill-filesystem"), {
			providerName: `supermesh-${role}`,
			includeDefaultRoots: false,
			customSkillDirs: roots
		});
		await fiber.await();
		return () => fiber.dispose();
	}
});
// src/ai/manager/index.ts
const manager = definePreset({
	id: "manager",
	name: "项目编排",
	description: "一个仓库一个：派 Worker、看汇报、收尾，任务走到哪一步由它推。不写代码。",
	instruction: composePrompt("manager"),
	order: 5,
	tools: [
		read_channel,
		send_channel,
		read_mailbox,
		inbox_list,
		inbox_kill,
		report$2,
		ask$2,
		escalate,
		hand_back_trigger,
		supervisor_list$1,
		list_ticket$2,
		link_ticket$1,
		link_context_thread,
		unlink_context_thread,
		stop_ticket,
		retry_ticket,
		create_worker,
		send,
		view,
		cancel,
		list_worker
	],
	plugins: [
		agentInstructions,
		compaction,
		commandGoal,
		{
			...skillFilesystem,
			config: { customSkillDirs: skill.roots("manager") }
		},
		timeContext,
		toolBash,
		toolRegistryPtc,
		toolFs,
		toolFsSearch,
		toolJobs,
		toolPresent,
		toolSchedule,
		toolPwsh,
		toolSkill,
		toolTodo,
		toolWeb
	]
});
// src/ai/_shared/tools/communicate.ts
const answer = defineTool({
	name: "answer",
	description: "回答下面升上来的 ask：填 answer，标 status=done，答案由投递队列送回发起方。Worker 这一轮已结束也会被重新拉起；会话已归档才改投项目编排。",
	parameters: {
		askId: {
			type: "string",
			required: true,
			description: "要回答的那条 ask 的 Inbox id。"
		},
		text: {
			type: "string",
			required: true,
			description: "答案正文。发起方会原样收到。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "单行回执：答案已记录并进入投递队列。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role === "worker") throw new Error("Worker 没有收件箱");
		const scope = references.scope(identity);
		if (!scope) throw new Error("会话身份不完整");
		const refs = await references.load(identity);
		const askId = refs.resolve("i", args.askId);
		await db.inbox.answerScoped(askId, args.text, scope, (/* @__PURE__ */ new Date()).toISOString());
		return `answered ${refs.short("i", askId)} · done · delivery=queued`;
	}
});
// src/ai/_shared/tools/memory.ts
function requireMainOrReception(identity) {
	if (!identity) throw new Error("当前会话没有 Supermesh 身份");
	if (identity.role !== "orchestrator" && identity.role !== "reception") throw new Error("仅主代理（前台接待 / 后台主编排）可读写持久记忆");
	return {
		role: identity.role,
		mainAgentId: identity.mainAgentId ?? "default"
	};
}
const memory_list = defineTool$1({
	name: "memory_list",
	description: "读取当前主代理的轻量持久记忆（MEMORY.md）与条数/字数配额。前台接待与后台主编排共享同一份主代理记忆。",
	parameters: {},
	output: {
		schema: {
			type: "string",
			description: "当前主代理的记忆条目与配额 JSON。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (_args, exec) => {
		const { mainAgentId } = requireMainOrReception(await session.resolve(exec.agent?.session.id ?? ""));
		const snapshot = await memory.read(mainAgentId);
		return JSON.stringify({
			mainAgentId: snapshot.mainAgentId,
			quota: snapshot.quota,
			limitsSource: snapshot.limitsSource,
			entries: snapshot.entries
		});
	}
});
const memory_upsert = defineTool$1({
	name: "memory_upsert",
	description: "写入或更新一条持久记忆（硬限总条数与单条字数）。仅保存跨会话仍有效的长期事实、人物偏好、群聊约定或重要决策；临时寒暄或一次性的工单过程不要写入。传 id 表示就地更新/合并已有条目。",
	parameters: {
		id: {
			type: "string",
			description: "可选既有记忆 ID（如 m-a1b2c3）；传入时更新该条目，省略则新增。"
		},
		section: {
			type: "string",
			required: true,
			enum: [
				"facts",
				"people",
				"groups",
				"decisions"
			],
			description: "记忆分区：facts=业务事实，people=人物与偏好，groups=群聊约定，decisions=近期决策。"
		},
		content: {
			type: "string",
			required: true,
			description: "单行精炼记忆内容（遵循当前单条字数上限，写清楚关键实体与约束）。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "保存结果与剩余配额 JSON。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const { mainAgentId } = requireMainOrReception(await session.resolve(exec.agent?.session.id ?? ""));
		if (!isMemorySection(args.section)) throw new Error("section 必须是 facts / people / groups / decisions 之一");
		const { entry, snapshot } = await memory.upsert(mainAgentId, {
			...args.id ? { id: args.id } : {},
			section: args.section,
			content: args.content
		});
		return JSON.stringify({
			entry,
			quota: snapshot.quota
		});
	}
});
const memory_delete = defineTool$1({
	name: "memory_delete",
	description: "删除一条过时或已失效的持久记忆，释放记忆条数与字数配额。",
	parameters: { id: {
		type: "string",
		required: true,
		description: "要删除的记忆 ID（由 memory_list 或注入的 MEMORY.md 获取）。"
	} },
	output: {
		schema: {
			type: "string",
			description: "删除结果与剩余配额 JSON。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const { mainAgentId } = requireMainOrReception(await session.resolve(exec.agent?.session.id ?? ""));
		const { removed, snapshot } = await memory.remove(mainAgentId, args.id);
		return JSON.stringify({
			removed,
			quota: snapshot.quota
		});
	}
});
// src/ai/_shared/tools/ticket.ts
const dispatch_ticket = defineTool({
	name: "dispatch_ticket",
	description: "把票派给它的项目编排：写一条 Inbox(type=manager, kind=ticket)。",
	parameters: {
		ticketId: {
			type: "string",
			required: true,
			description: "要派下去的票。归属由票自己决定，不用另外传项目。"
		},
		message: {
			type: "string",
			description: "附带给该项目编排的话。派新票时可省；只是提醒或调整时，写清楚要它做什么 —— 只说场景和约束，不要附实现方案。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "单行入队回执；不代表项目编排已开工。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role !== "orchestrator" && identity.role !== "supervisor") throw new Error("仅主编排或 Supervisor 可派票");
		const ticket = await db.ticket.requireOpen(args.ticketId);
		if (identity.role === "supervisor" && !(await db.supervisorTicket.listBySupervisor(identity.supervisorId)).some((row) => row.ticketId === ticket.id)) throw new Error("工单不属于当前 Supervisor");
		const decision = await authorization.recheck(ticket.id);
		if (!decision.allowed) throw new Error(authorizationDenialMessage(ticket.id, decision.reason));
		const refs = await references.load(identity);
		const row = await worker$1.notifyDispatch(ticket.id, {
			origin: identity.role,
			supervisorId: identity.supervisorId ?? null,
			message: args.message
		});
		return `queued ${ticket.id} → manager · ${refs.short("i", row.id)}`;
	}
});
const note_ticket = defineTool({
	name: "note_ticket",
	description: "把在别处得到的事实告诉这张票的项目编排：只传信息，不给授权，不改任何状态。",
	parameters: {
		ticketId: {
			type: "string",
			required: true,
			description: "要通知的票。消息进它所属项目编排的收件箱。"
		},
		text: {
			type: "string",
			required: true,
			description: "要说的事实，一句话，例如「A 把接口改成了 Y」。只说发生了什么，不要写成任务要求或实现建议。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "单行入队回执；不代表项目编排已读。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role !== "orchestrator" && identity.role !== "supervisor") throw new Error("仅主编排或 Supervisor 可通知项目");
		const ticket = await db.ticket.findById(args.ticketId);
		if (!ticket) throw new Error("工单不存在");
		if (identity.role === "supervisor" && !(await db.supervisorTicket.listBySupervisor(identity.supervisorId)).some((row) => row.ticketId === ticket.id)) throw new Error("工单不属于当前 Supervisor");
		const refs = await references.load(identity);
		const row = await db.inbox.enqueue({
			type: "manager",
			projectId: ticket.projectId,
			supervisorId: identity.supervisorId ?? null,
			origin: identity.role,
			kind: "notice",
			ticketId: ticket.id,
			message: args.text
		});
		return `queued ${ticket.id} → manager · ${refs.short("i", row.id)}`;
	}
});
// src/ai/_shared/tools/mesh.ts
async function currentRoom(chatId) {
	const policy = resolveGroupPolicy(await chat.loadConfig("ds-bot"), chatId);
	return meshRoomContext(chatId, policy.defaultProjectId);
}
const prefix = "ds-bot:group:";
function requireMeshSource(threadIds, source) {
	const rooms = threadIds.filter((id) => id.startsWith(prefix));
	if (!rooms.length && !source?.startsWith(prefix)) return;
	if (!source || source !== threadIds[0] || !rooms.includes(source) || rooms.some((id) => id !== source)) throw new Error("DS Bot 群建票必须以触发所在群为首条来源，不能同时关联其他群");
}
async function requireMeshProject(threadIds, projectId) {
	for (const id of threadIds) {
		if (!id.startsWith(prefix)) continue;
		if (!(await currentRoom(id.slice(13)))?.projects.some((project) => project.id === projectId)) throw new Error("项目不在当前 DS Bot 群的交付范围。请用 read_channel 的 meta 视图核对本群可用项目，必要时调整群工作目录或默认项目。");
	}
}
// src/ai/orchestrator/tools/communicate.ts
const ask_user = defineTool({
	name: "ask_user",
	description: "由主编排向用户提问。不支持选项卡片时显示文字，答案稍后送回。",
	parameters: {
		...questionParameters,
		triggerId: {
			type: "string",
			description: "问题发到哪个渠道；给了就锚在这条触发上，省略则只留在面板里。"
		},
		approval: {
			type: "object",
			additionalProperties: false,
			description: "群聊被动触发需要人工确认建单时附带的结构化审批信息；提供后必须同时传聊天触发的 triggerId 与非空 title，将在聊天渠道发送确认卡片/按钮并在面板待办提供一键允许/忽略。",
			properties: {
				title: {
					type: "string",
					required: true,
					description: "拟创建的工单标题（非空）。"
				},
				projectId: {
					type: "string",
					description: "拟归属的项目 ID（可选，若提供必须为可用项目 ID）。"
				},
				summary: {
					type: "string",
					description: "简短背景摘要。"
				}
			}
		}
	},
	output: {
		schema: {
			type: "string",
			description: "单行回执：ask 短 id 与 delivery=queued/panel。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role !== "orchestrator" && identity.role !== "reception") throw new Error("仅前台接待或主编排可调用");
		const refs = await references.load(identity);
		const triggerId = args.triggerId && refs.resolve("tr", args.triggerId);
		const approvalProject = args.approval?.projectId?.trim();
		const request = approvalProject ? {
			...args.approval,
			projectId: refs.resolve("p", approvalProject)
		} : args.approval;
		const trigger = triggerId ? await db.trigger.findById(triggerId) : null;
		if (triggerId && !trigger) throw new Error("触发不存在");
		const thread = trigger ? await db.thread.findById(trigger.threadId) : null;
		if (trigger && (!thread || thread.kind === "ci" || thread.kind !== "chat" && !thread.url)) throw new Error("该触发没有可回复地址");
		const triggerAuthority = trigger && thread?.kind === "chat" && isChatChannelId(thread.channelId) ? await resolveChatTriggerAuthority(trigger, thread) : null;
		if (request && trigger && thread?.kind === "chat" && isChatChannelId(thread.channelId) && Boolean(trigger.mentioned)) {
			if (triggerAuthority && !triggerAuthority.canPropose) throw new Error(`触发 ${refs.short("tr", trigger.id)} 的发送者当前权限档位不允许发起建单审批提案（canPropose=false）：请直接用 send_channel 自然婉拒，提示由管理员亲自 @ 发起任务。`);
		}
		const approval = request ? await normalizeAndValidateTicketApproval({
			approval: request,
			trigger,
			thread
		}) : void 0;
		const meshGroup = thread?.id.startsWith("ds-bot:group:") ? thread.refId.slice(6) : void 0;
		if (meshGroup && approval && !approval.projectId) throw new Error("群聊建单确认必须指定本群的项目 ID");
		if (thread && approval?.projectId) await requireMeshProject([thread.id], approval.projectId);
		const projectId = approval?.projectId ?? (meshGroup ? (await currentRoom(meshGroup))?.defaultProjectId : thread?.projectId) ?? null;
		const targetMainAgentId = identity.mainAgentId ?? thread?.mainAgentId ?? void 0;
		if (identity.role === "orchestrator" && trigger && thread?.kind === "chat" && await session.findReception(targetMainAgentId)) {
			const { row, mainAgentId } = await relayChatAskToReception({
				origin: "orchestrator",
				mainAgentId: identity.mainAgentId ?? thread.mainAgentId ?? null,
				projectId,
				triggerId: trigger.id,
				threadId: thread.id,
				question: args.question,
				detail: args.detail,
				options: args.options,
				multiSelect: args.multiSelect,
				allowCustom: args.allowCustom,
				approval
			});
			inbox.deliver().catch(() => void 0);
			return JSON.stringify({
				id: row.id,
				status: "relayed_to_reception",
				target: "reception",
				mainAgentId
			});
		}
		const row = await enqueueQuestion({
			origin: identity.role,
			mainAgentId: identity.mainAgentId ?? thread?.mainAgentId ?? null,
			triggerId: trigger?.id ?? null,
			threadId: thread?.id ?? null,
			projectId
		}, approval ? { question: args.question } : args);
		if (approval && trigger && thread?.kind === "chat" && isChatChannelId(thread.channelId)) {
			try {
				await registerTicketApproval({
					askId: row.id,
					channelId: thread.channelId,
					threadId: thread.id,
					triggerId: trigger.id,
					scope: triggerAuthority?.scope,
					chatId: triggerAuthority?.chatId,
					requesterId: triggerAuthority?.senderId || void 0,
					requesterName: trigger.actorName ?? void 0,
					question: args.question,
					payload: approval,
					skipRateLimit: triggerAuthority?.canDispatch === true
				});
			} catch (error) {
				await db.inbox.markDone(row.id, (/* @__PURE__ */ new Date()).toISOString()).catch(() => void 0);
				throw error;
			}
			chat.getChannel(thread.channelId)?.publish(row.id).catch(() => void 0);
		} else if (trigger && thread?.kind === "chat" && isChatChannelId(thread.channelId)) chat.getChannel(thread.channelId)?.publish(row.id).catch(() => void 0);
		return `ask ${refs.short("i", row.id)} · pending · delivery=${row.triggerId ? "queued" : "panel"}`;
	}
});
// src/ai/orchestrator/tools/observer.ts
async function observerTarget(refs, args) {
	const threadId = args.threadId && refs.resolve("th", args.threadId);
	const target = {
		threadId,
		channelId: args.channelId
	};
	if (!args.chatId || shortKind(args.chatId.trim()) !== "r") return {
		...target,
		chatId: args.chatId && refs.resolve("r", args.chatId)
	};
	const { channels } = await chat.getObserverRules({ includeRuns: false });
	for (const channel of channels) for (const group of channel.groups) refs.add("r", group.chatId);
	const chatId = refs.resolve("r", args.chatId);
	const thread = threadId && await db.thread.findById(threadId);
	if (thread && isChatChannelId(thread.channelId)) {
		const address = extractChatScopeAndId(thread.channelId, thread.refId);
		if (address.scope !== "group" || address.chatId !== chatId) throw new Error("群聊 ID 与话题不匹配");
	}
	const channelId = args.channelId ?? (thread && thread.channelId);
	if (!channels.some((channel) => (!channelId || channel.channelId === channelId) && channel.groups.some((group) => group.chatId === chatId))) throw new Error("该渠道没有对应的群聊");
	return {
		...target,
		chatId
	};
}
const get_chat_observer = defineTool({
	name: "get_chat_observer",
	description: "查看聊天渠道的群聊旁听语义规则（关注主题、忽略主题、立即触发关键词、补充指令）、已发现活跃群列表、实时缓冲/冷却/小时预算状态、近期旁听评估历史与规则变更记录。前台接待与主编排可调用，不暴露凭据或用户黑白名单。",
	parameters: {
		threadId: {
			type: "string",
			description: "可选话题 ID（直接取邮箱里的 threadId，自动识别聊天渠道与群聊 ID，免手动拆分）。"
		},
		channelId: {
			type: "string",
			description: "可选聊天渠道 ID（例如 feishu、qq 等已注册聊天渠道）；与 threadId 均省略则返回全部聊天渠道。"
		},
		chatId: {
			type: "string",
			description: "可选群聊 ID；提供（或由 threadId 自动提取）时聚焦返回该群的生效规则、实时状态与近期旁听历史。"
		},
		includeRuns: {
			type: "boolean",
			description: "是否附带近期旁听评估历史（默认 true），便于排查误报/漏报并自主优化主题规则。"
		},
		runLimit: {
			type: "integer",
			description: "返回的旁听评估历史条数（1–50，默认 10）。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "脱敏后的群聊旁听规则、实时状态与评估历史 JSON。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role !== "orchestrator" && identity.role !== "reception") throw new Error("仅前台接待或主编排可调用");
		if (args.channelId !== void 0 && !isChatChannelId(args.channelId)) throw new Error(`不支持的聊天渠道，可用聊天渠道：${listChatChannelIds().join("、")}`);
		if (args.runLimit !== void 0 && (!Number.isInteger(args.runLimit) || args.runLimit < 1 || args.runLimit > 50)) throw new Error("runLimit 必须是 1–50 之间的整数");
		const refs = await references.load(identity);
		return shortJson(refs, await chat.getObserverRules({
			...await observerTarget(refs, {
				threadId: args.threadId,
				channelId: args.channelId,
				chatId: args.chatId
			}),
			...args.includeRuns !== void 0 ? { includeRuns: args.includeRuns } : {},
			...args.runLimit !== void 0 ? { runLimit: args.runLimit } : {}
		}));
	}
});
const update_chat_observer = defineTool({
	name: "update_chat_observer",
	description: "自主调优聊天渠道全局或单群的旁听语义规则（关注主题、忽略闲聊主题、立即触发关键词、补充指令）。支持增量增删（优先使用，防止误删已有主题/关键词）与全量替换；每次修改都会记录变更日志。前台接待与主编排可调用，不能修改凭据、用户黑白名单、建单审批策略或渠道开关。",
	parameters: {
		threadId: {
			type: "string",
			description: "可选话题 ID（取邮箱里的 threadId，自动识别聊天渠道与群聊 ID）；与 channelId 至少提供一个。"
		},
		channelId: {
			type: "string",
			description: "可选聊天渠道 ID（例如 feishu、qq 等已注册聊天渠道）；未传 threadId 时必填。"
		},
		chatId: {
			type: "string",
			description: "可选群聊 ID；省略则更新渠道全局规则，提供（或由群聊 threadId 提取）则更新该群专属规则。"
		},
		scope: {
			type: "string",
			enum: ["channel", "group"],
			description: "可选显式作用域；传了 threadId 但希望修改渠道全局规则时设为 channel。"
		},
		instructions: {
			type: "string",
			description: "自然语言旁听补充指令（传空字符串可清空）。"
		},
		addFocusTopics: {
			type: "array",
			items: { type: "string" },
			description: "增量添加重点关注主题词（保留已有项，优先推荐）。"
		},
		removeFocusTopics: {
			type: "array",
			items: { type: "string" },
			description: "增量移除重点关注主题词。"
		},
		replaceFocusTopics: {
			type: "array",
			items: { type: "string" },
			description: "全量替换重点关注主题词列表（与 addFocusTopics / removeFocusTopics 互斥）。"
		},
		addIgnoreTopics: {
			type: "array",
			items: { type: "string" },
			description: "增量添加明确忽略的闲聊主题词（保留已有项，优先推荐）。"
		},
		removeIgnoreTopics: {
			type: "array",
			items: { type: "string" },
			description: "增量移除忽略主题词。"
		},
		replaceIgnoreTopics: {
			type: "array",
			items: { type: "string" },
			description: "全量替换忽略主题词列表（与 addIgnoreTopics / removeIgnoreTopics 互斥）。"
		},
		addTriggerKeywords: {
			type: "array",
			items: { type: "string" },
			description: "增量添加立即触发旁听关键词（支持普通子串或 /正则/，命中后跳过常规等待立即触发旁听）。"
		},
		removeTriggerKeywords: {
			type: "array",
			items: { type: "string" },
			description: "增量移除立即触发旁听关键词。"
		},
		replaceTriggerKeywords: {
			type: "array",
			items: { type: "string" },
			description: "全量替换立即触发旁听关键词列表（与 addTriggerKeywords / removeTriggerKeywords 互斥）。"
		},
		reason: {
			type: "string",
			required: true,
			description: "简明说明本次调整旁听规则的原因，将写入变更日志供人工追溯。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "更新后的群聊旁听语义规则与变更记录 JSON。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role !== "orchestrator" && identity.role !== "reception") throw new Error("仅前台接待或主编排可调用");
		if (!args.threadId?.trim() && !args.channelId?.trim()) throw new Error("必须提供 threadId 或 channelId 之一");
		if (args.channelId !== void 0 && !isChatChannelId(args.channelId)) throw new Error(`不支持的聊天渠道，可用聊天渠道：${listChatChannelIds().join("、")}`);
		const reason = args.reason.trim();
		if (!reason) throw new Error("reason 不能为空，请简明说明本次规则调整原因");
		if (args.replaceFocusTopics !== void 0 && (args.addFocusTopics !== void 0 || args.removeFocusTopics !== void 0)) throw new Error("replaceFocusTopics 不能与 addFocusTopics 或 removeFocusTopics 同时传入");
		if (args.replaceIgnoreTopics !== void 0 && (args.addIgnoreTopics !== void 0 || args.removeIgnoreTopics !== void 0)) throw new Error("replaceIgnoreTopics 不能与 addIgnoreTopics 或 removeIgnoreTopics 同时传入");
		if (args.replaceTriggerKeywords !== void 0 && (args.addTriggerKeywords !== void 0 || args.removeTriggerKeywords !== void 0)) throw new Error("replaceTriggerKeywords 不能与 addTriggerKeywords 或 removeTriggerKeywords 同时传入");
		if (!(args.instructions !== void 0 || args.addFocusTopics !== void 0 || args.removeFocusTopics !== void 0 || args.replaceFocusTopics !== void 0 || args.addIgnoreTopics !== void 0 || args.removeIgnoreTopics !== void 0 || args.replaceIgnoreTopics !== void 0 || args.addTriggerKeywords !== void 0 || args.removeTriggerKeywords !== void 0 || args.replaceTriggerKeywords !== void 0)) throw new Error("至少需要提供 instructions 或一项 focusTopics / ignoreTopics / triggerKeywords 修改参数");
		const refs = await references.load(identity);
		return shortJson(refs, await chat.updateObserverCriteria({
			...await observerTarget(refs, {
				threadId: args.threadId,
				channelId: args.channelId,
				chatId: args.chatId
			}),
			...args.scope !== void 0 ? { scope: args.scope } : {},
			...args.instructions !== void 0 ? { instructions: args.instructions } : {},
			...args.addFocusTopics !== void 0 ? { addFocusTopics: args.addFocusTopics } : {},
			...args.removeFocusTopics !== void 0 ? { removeFocusTopics: args.removeFocusTopics } : {},
			...args.replaceFocusTopics !== void 0 ? { replaceFocusTopics: args.replaceFocusTopics } : {},
			...args.addIgnoreTopics !== void 0 ? { addIgnoreTopics: args.addIgnoreTopics } : {},
			...args.removeIgnoreTopics !== void 0 ? { removeIgnoreTopics: args.removeIgnoreTopics } : {},
			...args.replaceIgnoreTopics !== void 0 ? { replaceIgnoreTopics: args.replaceIgnoreTopics } : {},
			...args.addTriggerKeywords !== void 0 ? { addTriggerKeywords: args.addTriggerKeywords } : {},
			...args.removeTriggerKeywords !== void 0 ? { removeTriggerKeywords: args.removeTriggerKeywords } : {},
			...args.replaceTriggerKeywords !== void 0 ? { replaceTriggerKeywords: args.replaceTriggerKeywords } : {},
			actor: identity.role,
			reason
		}));
	}
});
const request_group_preset_change = defineTool({
	name: "request_group_preset_change",
	description: "向群管理员发起「切换本群旁听场景预设」的审批确认（发送飞书/渠道确认卡片与面板待办）。仅在管理员同意后生效，未获批不改配置。前台接待与主编排可调用。",
	parameters: {
		triggerId: {
			type: "string",
			required: true,
			description: "当前群聊消息的触发 ID（来自邮箱 triggerId）。"
		},
		preset: {
			type: "string",
			required: true,
			enum: [
				"inherit",
				"quiet",
				"smart",
				"active"
			],
			description: "拟切换的场景预设：inherit（跟随渠道全局）、quiet（安静助手，仅响应 @ 与私聊）、smart（智能旁听，推荐）、active（活跃值守，高频快速响应）。"
		},
		reason: {
			type: "string",
			required: true,
			description: "向管理员说明为什么建议切换该群预设的简短理由。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "预设切换审批单 ID 与投递状态 JSON。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role !== "orchestrator" && identity.role !== "reception") throw new Error("仅前台接待或主编排可调用");
		const trigger = await db.trigger.findById(args.triggerId.trim());
		if (!trigger) throw new Error("触发不存在");
		const thread = await db.thread.findById(trigger.threadId);
		if (!thread || thread.kind !== "chat" || !isChatChannelId(thread.channelId)) throw new Error("仅聊天渠道群聊支持切换场景预设");
		const { scope, chatId } = extractChatScopeAndId(thread.channelId, thread.refId);
		if (scope !== "group" || !chatId) throw new Error("私聊不支持切换群聊场景预设，请在目标群聊中发起");
		const preset = args.preset;
		if (![
			"inherit",
			"quiet",
			"smart",
			"active"
		].includes(preset)) throw new Error("preset 必须是 inherit / quiet / smart / active 之一");
		const reason = args.reason.trim();
		if (!reason) throw new Error("reason 不能为空，请写清切换预设的理由");
		const presetLabel = CHAT_SCENARIO_PRESET_LABELS[preset];
		const chatName = thread.title?.trim() || chatId;
		const question = `申请将群「${chatName}」的场景预设切换为「${presetLabel}」。\n原因：${reason}\n请管理员确认是否同意切换？`;
		const row = await enqueueQuestion({
			origin: identity.role,
			mainAgentId: identity.mainAgentId ?? thread.mainAgentId ?? null,
			triggerId: trigger.id,
			threadId: thread.id,
			projectId: thread.projectId ?? null
		}, { question });
		await registerTicketApproval({
			askId: row.id,
			channelId: thread.channelId,
			threadId: thread.id,
			triggerId: trigger.id,
			chatId,
			question,
			payload: {
				kind: "group_preset",
				targetPreset: preset,
				chatName,
				title: `切换群预设为「${presetLabel}」`,
				summary: reason
			}
		});
		chat.getChannel(thread.channelId)?.publish(row.id).catch(() => void 0);
		return JSON.stringify({
			id: row.id,
			status: "pending_approval",
			channelId: thread.channelId,
			chatId,
			targetPreset: preset,
			presetLabel
		});
	}
});
// src/ai/orchestrator/tools/supervisor.ts
const supervisor_list = defineTool({
	name: "supervisor_list",
	description: "列全部 Supervisor，字段完整：标题、原因、状态、关联工单、各自进度。",
	parameters: { status: {
		type: "string",
		enum: ["active", "closed"],
		description: "只看在协调中的或已收工的；省略表示只看 active。"
	} },
	output: {
		schema: {
			type: "string",
			description: "Supervisor 列表，含 title / reason / status / 关联工单。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role !== "orchestrator") throw new Error("仅主编排可调用");
		const rows = await db.supervisor.listByStatus(args.status ?? "active");
		const result = await Promise.all(rows.map(async (row) => ({
			...row,
			tickets: await Promise.all((await db.supervisorTicket.listBySupervisor(row.id)).map((link) => db.ticket.findById(link.ticketId)))
		})));
		return shortJson(await references.load(identity), result, "sv");
	}
});
const create_supervisor = defineTool({
	name: "create_supervisor",
	description: "跨项目时拉起一个临时协调者：建记录并起会话，把双方上下文写进开场。",
	parameters: {
		title: {
			type: "string",
			required: true,
			description: "一句话说明它在协调什么，例如「T-105 需要 B/x 配合」。"
		},
		reason: {
			type: "string",
			required: true,
			description: "为什么拉起来，写清卡在哪，方便事后回溯。"
		},
		ticketIds: {
			type: "array",
			items: { type: "string" },
			required: true,
			description: "它协调的那几张票，通常每个项目一张。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "单行回执：新协调者短 id、会话与关联票。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role !== "orchestrator") throw new Error("仅主编排可调用");
		const ticketIds = [...new Set(args.ticketIds)];
		if (!ticketIds.length) throw new Error("至少需要一张工单");
		const tickets = await Promise.all(ticketIds.map((id) => db.ticket.requireOpen(id)));
		const refs = await references.load(identity);
		const id = randomUUID();
		const now = (/* @__PURE__ */ new Date()).toISOString();
		await db.supervisor.create({
			id,
			title: args.title,
			reason: args.reason,
			status: "active",
			sessionId: null,
			createdAt: now,
			closedAt: null
		});
		for (const ticketId of ticketIds) await db.supervisorTicket.link(id, ticketId, now);
		const sessionId = await session.create("supervisor", {
			supervisorId: id,
			title: args.title
		});
		await db.supervisor.attachSession(id, sessionId);
		await db.inbox.enqueue({
			type: "supervisor",
			supervisorId: id,
			origin: "orchestrator",
			kind: "notice",
			title: args.title,
			message: JSON.stringify({
				title: args.title,
				reason: args.reason,
				tickets
			})
		});
		await inbox.notify(await session.activate(sessionId));
		return `created ${refs.short("sv", id)} · session=${refs.short("s", sessionId)} · tickets=${ticketIds.join(",")}`;
	}
});
const close_supervisor = defineTool({
	name: "close_supervisor",
	description: "关掉 Supervisor：status=closed，关联工单退回各自项目编排。reason 会原样进每个持票项目编排的收件箱。",
	parameters: {
		supervisorId: {
			type: "string",
			required: true,
			description: "要关掉的 Supervisor。"
		},
		reason: {
			type: "string",
			required: true,
			description: "为什么关。会原样进每个关联工单所属项目编排的收件箱 —— 它们要凭这句话决定那几张票接下来怎么办。写清是「做完了」还是「不做了、各自收摊」。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "单行回执：关闭的协调者与已通知的项目。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role !== "orchestrator") throw new Error("仅主编排可调用");
		const refs = await references.load(identity);
		const row = await db.supervisor.findById(refs.resolve("sv", args.supervisorId));
		if (!row) throw new Error("Supervisor 不存在");
		if (row.status === "closed") return `closed ${refs.short("sv", row.id)} · notified=none`;
		const tickets = await Promise.all((await db.supervisorTicket.listBySupervisor(row.id)).map((link) => db.ticket.findById(link.ticketId)));
		const projects = [...new Set(tickets.flatMap((ticket) => ticket ? [ticket.projectId] : []))];
		for (const projectId of projects) await db.inbox.enqueue({
			id: `supervisor-close:${row.id}:${projectId}`,
			type: "manager",
			projectId,
			supervisorId: row.id,
			origin: "orchestrator",
			kind: "notice",
			title: row.title,
			message: `${args.reason}\n${tickets.filter((ticket) => ticket?.projectId === projectId).map((ticket) => ticket.id).join(", ")}`
		});
		await db.supervisor.close(row.id, (/* @__PURE__ */ new Date()).toISOString());
		if (row.sessionId) await archive.session(row.sessionId);
		return `closed ${refs.short("sv", row.id)} · notified=${projects.length ? projects.map((id) => refs.short("p", id)).join(",") : "none"}`;
	}
});
const attach_tickets_to_supervisor = defineTool({
	name: "attach_tickets_to_supervisor",
	description: "扩大 Supervisor 的范围：加关联工单，并自动通知该项目编排。",
	parameters: {
		supervisorId: {
			type: "string",
			required: true,
			description: "要扩范围的 Supervisor。"
		},
		ticketIds: {
			type: "array",
			items: { type: "string" },
			required: true,
			description: "要加进去的票。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "单行回执：挂载后的协调者与票。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role !== "orchestrator") throw new Error("仅主编排可调用");
		const refs = await references.load(identity);
		const row = await db.supervisor.findById(refs.resolve("sv", args.supervisorId));
		if (!row || row.status !== "active") throw new Error("Supervisor 不存在或已关闭");
		const tickets = await Promise.all([...new Set(args.ticketIds)].map((id) => db.ticket.requireOpen(id)));
		const existing = await db.supervisorTicket.listBySupervisor(row.id);
		const added = tickets.filter((ticket) => !existing.some((link) => link.ticketId === ticket.id));
		for (const ticket of added) await db.supervisorTicket.link(row.id, ticket.id, (/* @__PURE__ */ new Date()).toISOString());
		for (const projectId of new Set(added.map((ticket) => ticket.projectId))) await db.inbox.enqueue({
			type: "manager",
			projectId,
			supervisorId: row.id,
			origin: "orchestrator",
			kind: "notice",
			title: row.title,
			message: `加入 Supervisor ${row.id}: ${added.filter((ticket) => ticket.projectId === projectId).map((ticket) => ticket.id).join(", ")}`
		});
		return `attached ${refs.short("sv", row.id)} · tickets=${added.length ? added.map((ticket) => ticket.id).join(",") : "none"}`;
	}
});
const detach_tickets_from_supervisor = defineTool({
	name: "detach_tickets_from_supervisor",
	description: "缩小 Supervisor 的范围：去掉关联工单，退回原项目，并自动通知该项目编排。**不取消** —— 取消是人的决定。",
	parameters: {
		supervisorId: {
			type: "string",
			required: true,
			description: "要缩范围的 Supervisor。"
		},
		ticketIds: {
			type: "array",
			items: { type: "string" },
			required: true,
			description: "要退回原项目的票。"
		},
		reason: {
			type: "string",
			required: true,
			description: "为什么摘出来。会进退回票所属项目编排的收件箱 —— 它要凭这句话知道那张票现在归谁管、还要不要继续等。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "单行回执：摘除后的协调者与票。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role !== "orchestrator") throw new Error("仅主编排可调用");
		const refs = await references.load(identity);
		const row = await db.supervisor.findById(refs.resolve("sv", args.supervisorId));
		if (!row) throw new Error("Supervisor 不存在");
		const existing = await db.supervisorTicket.listBySupervisor(row.id);
		const ids = [...new Set(args.ticketIds)].filter((id) => existing.some((link) => link.ticketId === id));
		const tickets = await Promise.all(ids.map((id) => db.ticket.findById(id)));
		for (const ticketId of ids) await db.supervisorTicket.unlink(row.id, ticketId);
		for (const projectId of new Set(tickets.flatMap((ticket) => ticket ? [ticket.projectId] : []))) await db.inbox.enqueue({
			type: "manager",
			projectId,
			supervisorId: row.id,
			origin: "orchestrator",
			kind: "notice",
			title: row.title,
			message: `${args.reason}\n${tickets.filter((ticket) => ticket?.projectId === projectId).map((ticket) => ticket.id).join(", ")}`
		});
		return `detached ${refs.short("sv", row.id)} · tickets=${ids.length ? ids.join(",") : "none"}`;
	}
});
// src/ai/_shared/tools/issue-refs.ts
const issueRefs$1 = {
	type: "array",
	items: { type: "number" },
	description: "工单项目仓库的 GitHub Issue 编号或 GitLab Issue IID，正整数数组，不含 PR/MR。"
};
function issueWarning(linked, ...texts) {
	const mentioned = /* @__PURE__ */ new Set();
	for (const text of texts) for (const match of text?.matchAll(/(?:#|＃|\bissues?\s*(?:[:：/]\s*)?)(\d+)(?:\s*[,，、]\s*\d+)*/gi) ?? []) for (const ref of match[0].match(/\d+/g) ?? []) mentioned.add(Number(ref));
	if (mentioned.size < 2) return;
	const missing = [...mentioned].filter((ref) => !linked.includes(ref));
	if (missing.length) return `提及的编号 ${missing.map((ref) => `#${ref}`).join("、")} 未关联。请核对原始需求、项目和资源类型，确认是待解决的 Issue 后再补充 issueRefs。`;
}
// src/service/issue-refs.ts
async function repositoryFor(remoteUrl) {
	const repository = resource$1.of(remoteUrl);
	if (repository) return {
		channelId: "github",
		repository
	};
	const remote = resource.remote(remoteUrl, await gitlab.site());
	if (!remote) throw new ChannelError("unknown_repository");
	return {
		channelId: "gitlab",
		...remote
	};
}
function validateUrl(repo, number, url) {
	const target = repo.channelId === "github" ? resource$1.parse(url) : resource.parse(url, repo.site);
	if (target.kind !== "issue") throw new ChannelError("not_issue");
	if (target.repository !== repo.repository || target.number !== number) throw new ChannelError("source_repository_mismatch");
}
async function resolve(projectId, repo, number, signal) {
	const { channelId, repository } = repo;
	const refId = repo.channelId === "github" ? `${repository}:${number}` : `${resource.source(repo)}:issue:${number}`;
	const existing = await db.thread.findByRef(channelId, refId);
	if (existing) {
		if (existing.kind !== "issue") throw new ChannelError("not_issue");
		if (existing.projectId && existing.projectId !== projectId) throw new ChannelError("source_repository_mismatch");
		validateUrl(repo, number, text(existing.url));
		if (existing.title !== `#${number}`) return {
			number,
			thread: existing,
			existing: true
		};
	}
	const row = record(repo.channelId === "github" ? await github.request(`repos/${repository}/issues/${number}`, signal) : await gitlab.request(repo.site, resource.apiRoot({
		...repo,
		kind: "issue",
		number
	}), signal));
	if (row.pull_request) throw new ChannelError("not_issue");
	if ((channelId === "github" ? row.number : row.iid) !== number) throw new ChannelError("source_repository_mismatch");
	const url = text(channelId === "github" ? row.html_url : row.web_url);
	validateUrl(repo, number, url);
	const state = row.state === "opened" ? "open" : row.state;
	if (state !== "open" && state !== "closed") throw new ChannelError("invalid_response");
	return {
		number,
		thread: {
			id: existing?.id ?? `${channelId}:${refId}`,
			channelId,
			mainAgentId: existing?.mainAgentId ?? null,
			projectId,
			refId,
			kind: "issue",
			title: text(row.title),
			url,
			createdAt: timestamp(row.created_at),
			updatedAt: timestamp(row.updated_at),
			triage: existing?.triage ?? "pending",
			triagedAt: existing?.triagedAt ?? null
		},
		existing: Boolean(existing),
		state
	};
}
function reason(error) {
	if (!(error instanceof ChannelError)) throw error;
	return error.code.split(":")[0];
}
const issueRefs = defineService({ async prepare(projectId, refs, signal) {
	const issues = [];
	const errors = [];
	const numbers = [...new Set(refs)];
	for (const issueRef of numbers) if (!Number.isSafeInteger(issueRef) || issueRef <= 0) errors.push({
		issueRef,
		reason: "invalid_issue_ref"
	});
	if (!numbers.length || errors.length) return {
		issues,
		errors,
		remoteUrl: void 0
	};
	const project = await db.project.findById(projectId);
	const remoteUrl = project?.remoteUrl;
	let repo;
	try {
		if (!project?.enabled) throw new ChannelError(project ? "project_disabled" : "unknown_project");
		repo = await repositoryFor(project.remoteUrl);
		if (!(await db.channel.findById(repo.channelId))?.enabled) throw new ChannelError("channel_disabled");
	} catch (error) {
		return {
			issues,
			remoteUrl,
			errors: numbers.map((issueRef) => ({
				issueRef,
				reason: reason(error)
			}))
		};
	}
	for (const issueRef of numbers) {
		signal?.throwIfAborted();
		try {
			issues.push(await resolve(projectId, repo, issueRef, signal));
		} catch (error) {
			signal?.throwIfAborted();
			errors.push({
				issueRef,
				reason: reason(error)
			});
		}
	}
	return {
		issues,
		errors,
		remoteUrl
	};
} });
// src/service/ticket-issues.ts
function numbers(threads) {
	return [...new Set(threads.filter((row) => row.kind === "issue" && ["github", "gitlab"].includes(row.channelId)).map((row) => Number(row.refId.split(":").at(-1))).filter((n) => Number.isSafeInteger(n) && n > 0))].sort((a, b) => a - b);
}
async function linked(models, ticketId) {
	const links = await models.links.listByTicket(ticketId);
	return (await Promise.all(links.map((link) => models.thread.findById(link.threadId)))).filter((row) => row !== void 0);
}
function changes(before, after, requested, errors = []) {
	const added = after.filter((n) => !before.includes(n));
	const removed = before.filter((n) => !after.includes(n));
	return {
		issueRefs: after,
		added,
		removed,
		unchanged: [...new Set(requested)].filter((n) => !added.includes(n) && !removed.includes(n)),
		errors
	};
}
async function validate(models, projectId, batch, unlink = false) {
	if (!batch.issues.length) return;
	const project = await models.project.findById(projectId);
	if (!project?.enabled || project.remoteUrl !== batch.remoteUrl) throw new Error("项目已停用或仓库已更改，请重新核实");
	for (const { number, thread, state } of batch.issues) {
		const current = await models.thread.findById(thread.id);
		if (current && (current.kind !== "issue" || current.refId !== thread.refId || current.channelId !== thread.channelId || current.projectId && current.projectId !== projectId)) throw new Error(`#${number} 话题类型或项目归属不符`);
		if (unlink) continue;
		if (!current || state) await models.thread.record(thread);
		await models.thread.bindProject(thread.id, projectId);
		if (state) await models.state.set(thread.channelId, `issue-state:${thread.id}`, JSON.stringify(state), (/* @__PURE__ */ new Date()).toISOString());
	}
}
function failure(error, refs) {
	if (!refs?.length || !(error instanceof Error)) throw error;
	return [{ reason: error.message }];
}
const ticketIssues = defineService({
	async create(input) {
		const { projectId, title, threadIds, description, issueRefs: refs = [] } = input;
		if (!threadIds.length) throw new Error("至少需要一条来源话题");
		const batch = await issueRefs.prepare(projectId, refs);
		if (batch.errors.length) return changes([], [], [], batch.errors);
		const sourceThread = await db.thread.findById(threadIds[0]);
		const prepared = input.authorization ?? await authorization.prepareGrant({
			channelId: sourceThread?.channelId ?? threadIds[0].split(":")[0] ?? "",
			basis: "manual",
			projectId,
			threadIds,
			triggerId: null,
			threadId: threadIds[0] ?? null,
			actorName: null,
			actorId: null
		});
		try {
			return await db.ticket.withThreads(async (models) => {
				await validate(models, projectId, batch);
				await registerMissingThreads(threadIds, input.inferred ?? "off", models.thread);
				const ids = [...threadIds, ...batch.issues.map((issue) => issue.thread.id)];
				const ticket = await models.ticket.createWithThreads(projectId, title, ids, description, input.mainAgentId ?? sourceThread?.mainAgentId ?? null);
				await models.authorization.append({
					id: randomUUID(),
					ticketId: ticket.id,
					...prepared,
					createdAt: (/* @__PURE__ */ new Date()).toISOString(),
					recheckedAt: null,
					recheckResult: null,
					recheckReason: null,
					revokedAt: null
				});
				return {
					...ticket,
					ticketId: ticket.id,
					...changes([], numbers(await linked(models, ticket.id)), refs)
				};
			});
		} catch (error) {
			return changes([], [], [], failure(error, refs));
		}
	},
	async change(ticketId, action, refs = [], threadId, message, relation = "followed") {
		const ticket = await db.ticket.findById(ticketId);
		if (!ticket) throw new Error("工单不存在");
		if (!threadId && !refs.length) throw new Error("请提供 threadId 或 issueRefs");
		const batch = await issueRefs.prepare(ticket.projectId, refs);
		const failed = async (errors) => {
			const current = numbers(await linked({
				links: db.ticketThread,
				thread: db.thread
			}, ticketId));
			return {
				ticketId,
				...changes(current, current, [], errors)
			};
		};
		if (batch.errors.length) return failed(batch.errors);
		const unlink = action === "unlink";
		try {
			return await db.ticket.withThreads(async (models) => {
				const target = await models.ticket.findById(ticketId);
				if (!target || !unlink && target.status === "cancelled") throw new Error("工单不存在或已 cancelled");
				const before = await linked(models, ticketId);
				await validate(models, target.projectId, batch, unlink);
				const ids = new Set(batch.issues.map((issue) => issue.thread.id));
				if (threadId) ids.add(threadId);
				const at = new Date(Math.max(Date.now(), Date.parse(target.createdAt) + 1)).toISOString();
				let changed = false;
				for (const id of ids) {
					const existing = before.find((row) => row.id === id);
					const existingRelation = existing ? await models.links.findRelation(ticketId, id) : void 0;
					const topic = existing ?? await models.thread.findById(id);
					if (unlink) {
						if (existingRelation === "source") throw new Error("不能摘掉触发来源话题：那是这张票从哪来的唯一记录。要在同一话题上重新开工，另开一张票即可。");
						if (!existing && id === threadId) throw new Error("订阅不存在");
						if (!existing) continue;
						await models.links.unlink(ticketId, id);
					} else {
						if (existing) {
							if (existingRelation === "context" && relation !== "context") {
								await models.links.setRelation(ticketId, id, relation);
								changed = true;
							}
							continue;
						}
						if (!topic) throw new Error("话题不存在");
						if (topic.kind === "pull" && topic.url && relation !== "context") {
							const claim = await models.ticket.claimPullRequest(ticketId, id, topic.url, at);
							if (!claim.ok) {
								if (claim.reason === "owned") throw new Error(`这条变更请求已经绑定在 ${claim.owner} 上：一个 PR 只能属于一张票，不能同时挂到两张。`);
								if (claim.reason === "bound") throw new Error(`这张票已经绑定了另一个变更请求（${target.prUrl}），不能再挂第二个。`);
								throw new Error("工单已结束");
							}
						} else await models.links.link(ticketId, id, at, relation);
					}
					changed = true;
					await models.inbox.enqueue({
						type: "manager",
						projectId: target.projectId,
						origin: "orchestrator",
						kind: unlink ? "notice" : "ticket",
						ticketId,
						threadId: id,
						message: message ?? (unlink ? `解除关联：${topic?.title}` : topic?.title ?? id)
					});
				}
				return {
					ticketId,
					...changes(numbers(before), numbers(await linked(models, ticketId)), refs),
					...unlink ? { unlinked: true } : {
						linked: true,
						existing: !changed
					}
				};
			});
		} catch (error) {
			return failed(failure(error, refs));
		}
	}
});
// src/ai/orchestrator/tools/thread.ts
const triage_thread = defineTool({
	name: "triage_thread",
	description: "给一条还没活票跟着的话题定归属。判一次就固定，之后不再打扰主编排；人叫停的票不占话题，可以重新判。",
	parameters: {
		threadId: {
			type: "string",
			required: true,
			description: "话题 id，优先使用工具返回的 th: 短 ID，也可传历史完整 ID。"
		},
		action: {
			type: "string",
			enum: ["claim", "ignore"],
			required: true,
			description: "claim 归给某个项目；ignore 判为不用处理，之后不投递，除非有人又 @ 了我们。"
		},
		projectId: {
			type: "string",
			description: "action=claim 时必给：话题归哪个项目。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "单行回执：claimed 话题与项目，或 ignored 话题。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role !== "orchestrator") throw new Error("仅主编排可调用");
		const refs = await references.load(identity);
		const projectId = args.projectId && refs.resolve("p", args.projectId);
		const thread = await db.thread.findById(refs.resolve("th", args.threadId));
		if (!thread) throw new Error("话题不存在");
		const followers = await db.ticketThread.listFollowers(thread.id);
		const live = followers.filter((row) => row.status !== "cancelled");
		if (live.length) throw new Error(`已有工单订阅的话题不能分诊：${live.map((row) => `${row.ticketId}（${row.status}）`).join("、")} 还跟着它。`);
		if (!followers.length && thread.triage !== "pending") throw new Error("话题已分诊");
		if (args.action === "claim") {
			if (!projectId || !await db.project.findById(projectId)) throw new Error("claim 必须指定存在的 projectId");
			await requireMeshProject([thread.id], projectId);
			await db.thread.claim(thread.id, projectId, (/* @__PURE__ */ new Date()).toISOString());
		} else await db.thread.ignore(thread.id, (/* @__PURE__ */ new Date()).toISOString());
		const updated = await db.thread.findById(thread.id);
		if (!updated) throw new Error("话题不存在");
		const short = refs.short("th", updated.id);
		return updated.triage === "ignored" ? `ignored ${short}` : `claimed ${short} · project=${updated.projectId ? refs.short("p", updated.projectId) : "null"}`;
	}
});
const attach_thread_to_ticket = defineTool({
	name: "attach_thread_to_ticket",
	description: "为已有工单追加明确指向它的话题或 Issue；提供 triggerId 时把该触发重新交给这张票判断。重复关联不重复订阅。",
	parameters: {
		ticketId: {
			type: "string",
			required: true,
			description: "接管这条话题的票。已被人叫停（cancelled）的票挂不上。"
		},
		threadId: {
			type: "string",
			description: "要挂上去的话题 id，与 issueRefs 至少提供一项。"
		},
		triggerId: {
			type: "string",
			description: "可选：把一条已经收到但需要重新归属的触发同步交给这张票处理，使用 tr: 短 ID。提供时会校验触发属于该话题。"
		},
		issueRefs: issueRefs$1,
		note: {
			type: "string",
			description: "一句话路由背景或人给的约束，不要写实现建议，也不要复述原文。"
		},
		relation: {
			type: "string",
			enum: ["followed", "context"],
			description: "默认 followed：作为该票的跟进订阅，参与归属判断与授权；context 仅上下文订阅：只投递上下文，不授予跟进所有权、不恢复已结束票、不作为授权。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "单行回执：挂载结果与 Issue 校验明细。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role !== "orchestrator") throw new Error("仅主编排可调用");
		const ticket = await db.ticket.findById(args.ticketId);
		if (!ticket || ticket.status === "cancelled") throw new Error("工单不存在或已 cancelled");
		if (args.threadId === void 0 && !args.issueRefs?.length && args.triggerId === void 0) throw new Error("请提供 threadId、issueRefs 或 triggerId");
		const refs = await references.load(identity);
		let thread = args.threadId === void 0 ? void 0 : await db.thread.findById(refs.resolve("th", args.threadId));
		if (args.threadId !== void 0 && !thread) throw new Error("话题不存在");
		const trigger = args.triggerId === void 0 ? void 0 : await db.trigger.findById(refs.resolve("tr", args.triggerId));
		if (args.triggerId !== void 0 && !trigger) throw new Error("触发不存在");
		const relation = args.relation ?? "followed";
		if (relation === "context" && trigger) throw new Error("仅上下文订阅不能接收或接手触发");
		if (trigger) {
			if (thread && trigger.threadId !== thread.id) throw new Error("触发不属于指定话题");
			thread = await db.thread.findById(trigger.threadId);
			if (!thread) throw new Error("话题不存在");
		}
		if (thread?.kind === "chat" && isChatChannelId(thread.channelId)) {
			const admission = await latestTriggerStrength([thread.id]);
			if (admission) {
				const trigger = await db.trigger.findById(admission.triggerId);
				if (Boolean(trigger?.mentioned) && admission.strength !== "explicit" && admission.strength !== "self") {
					if (!await hasTicketApprovalGrant(thread.channelId, {
						projectId: ticket.projectId,
						triggerId: admission.triggerId,
						threadId: thread.id
					})) {
						if ((trigger ? await resolveChatTriggerAuthority(trigger, thread) : null)?.canPropose) throw new Error(`触发 ${refs.short("tr", admission.triggerId)} 的发送者为普通成员，将群聊话题挂载到工单需先经管理员批准：请先调用 ask_user（附 triggerId 与 approval）发起确认。`);
						throw new Error(`触发 ${refs.short("tr", admission.triggerId)} 的发送者不是管理员，不能将群聊话题挂载到工单或驱动既有任务。`);
					}
				}
			}
		}
		if (thread) await requireMeshProject([thread.id], ticket.projectId);
		const result = await ticketIssues.change(ticket.id, "attach", args.issueRefs, thread?.id, args.note, relation);
		if (trigger && "linked" in result) {
			const attached = await triggerRouting.attach(ticket.id, trigger.id, args.note);
			return formatTicketChange(refs, "attach", {
				...result,
				linked: Boolean(result.linked),
				triggerId: trigger.id,
				reopened: attached.reopened
			});
		}
		return formatTicketChange(refs, "attach", result);
	}
});
const unlink_thread = defineTool({
	name: "unlink_thread",
	description: "解除工单与话题或 Issue 的关联，不删除或关闭 Issue，不能解除触发来源。",
	parameters: {
		ticketId: {
			type: "string",
			required: true,
			description: "要摘掉订阅的票。"
		},
		threadId: {
			type: "string",
			description: "要摘掉的话题 id，与 issueRefs 至少提供一项。"
		},
		issueRefs: issueRefs$1,
		reason: {
			type: "string",
			description: "一句话说明为什么不相关。传 threadId 时必填。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "单行回执：摘除结果与 Issue 校验明细。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role !== "orchestrator") throw new Error("仅主编排可调用");
		if (args.threadId === void 0 && !args.issueRefs?.length) throw new Error("请提供 threadId 或非空 issueRefs");
		if (args.threadId !== void 0 && !args.reason?.trim()) throw new Error("解除话题关联须提供 reason");
		const refs = await references.load(identity);
		const threadId = args.threadId === void 0 ? void 0 : refs.resolve("th", args.threadId);
		return formatTicketChange(refs, "unlink", await ticketIssues.change(args.ticketId, "unlink", args.issueRefs, threadId, args.reason));
	}
});
const delegate_manager = defineTool({
	name: "delegate_manager",
	description: "把只读查询（query：查仓库代码/issue/PR/日志，无副作用，允许有只读权限的普通成员触发）或仓库级写工作流（triage/review/simplify 及一般项目级请求，须遵守管理员或审批准入边界）路由给目标项目编排，不额外建票。",
	parameters: {
		projectId: {
			type: "string",
			required: true,
			description: "目标已启用项目的 id。"
		},
		workflow: {
			type: "string",
			enum: [
				"query",
				"triage",
				"review",
				"simplify"
			],
			description: "建议项目编排执行的内置工作流：query 表示严格只读查询（查代码、查 issue/PR、排障答疑，不建票、不派 Worker、不改动代码与远端状态）；triage/review/simplify 为仓库级写/评审工作流；省略表示一般项目级请求。"
		},
		title: {
			type: "string",
			description: "一行摘要；省略时优先取关联话题标题。"
		},
		message: {
			type: "string",
			required: true,
			description: "分诊结论、目标、范围与约束，以及相关上下文（不写实现方案）。"
		},
		threadId: {
			type: "string",
			description: "关联话题 id，便于项目编排读取原上下文。"
		},
		triggerId: {
			type: "string",
			description: "引起本次路由的触发 id，便于项目编排读取原触发并在需要时通过 send_channel 回复。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "单行入队回执：已交给项目编排收件箱。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role !== "orchestrator") throw new Error("仅主编排可调用");
		const refs = await references.load(identity);
		const threadId = args.threadId && refs.resolve("th", args.threadId);
		const triggerId = args.triggerId && refs.resolve("tr", args.triggerId);
		const project = await db.project.findById(refs.resolve("p", args.projectId));
		if (!project) throw new Error("项目不存在");
		if (!project.enabled) throw new Error("项目未启用，不能路由工作流");
		const trigger = triggerId ? await db.trigger.findById(triggerId) : void 0;
		if (triggerId && !trigger) throw new Error("触发不存在");
		const resolvedThreadId = threadId ?? trigger?.threadId;
		const thread = resolvedThreadId ? await db.thread.findById(resolvedThreadId) : void 0;
		if (threadId && !thread) throw new Error("话题不存在");
		if (trigger && threadId && trigger.threadId !== threadId) throw new Error("触发不属于指定话题");
		if (thread) await requireMeshProject([thread.id], project.id);
		const isReadOnlyQuery = args.workflow === "query";
		let consumeChatApproval = null;
		if (trigger || thread) {
			const admission = await latestTriggerStrength(thread ? [thread.id] : [], trigger?.id);
			if (admission) {
				const source = refs.short("tr", admission.triggerId);
				const admittedTrigger = await db.trigger.findById(admission.triggerId);
				const admittedThread = admittedTrigger ? await db.thread.findById(admittedTrigger.threadId) : thread;
				if (admittedThread?.kind === "chat" && isChatChannelId(admittedThread.channelId)) {
					if (isReadOnlyQuery) {
						const authority = admittedTrigger ? await resolveChatTriggerAuthority(admittedTrigger, admittedThread) : null;
						if (authority && !authority.canReadRepo) throw new Error(`触发 ${source} 的发送者当前权限档位不允许只读查询仓库（canReadRepo=false）：请直接自然婉拒。`);
					} else if (Boolean(admittedTrigger?.mentioned) && admission.strength !== "self") {
						if (admission.strength !== "explicit") {
							if (!await hasTicketApprovalGrant(admittedThread.channelId, {
								projectId: project.id,
								triggerId: admission.triggerId,
								threadId: admittedThread.id
							})) {
								if ((admittedTrigger ? await resolveChatTriggerAuthority(admittedTrigger, admittedThread) : null)?.canPropose) throw new Error(`触发 ${source} 的发送者为普通成员，执行该工作流需管理员批准：请先调用 ask_user（带上 triggerId: "${source}" 与 approval: { title, projectId: "${refs.short("p", project.id)}", summary }）发起确认，待管理员批准后再路由。若只是只读查代码或查 issue/PR，请改传 workflow: "query"。`);
								throw new Error(`触发 ${source} 的发送者不是管理员，没有派活与路由写工作流权限：只能正常聊天或礼貌婉拒。`);
							}
							consumeChatApproval = {
								channelId: admittedThread.channelId,
								triggerId: admission.triggerId,
								threadId: admittedThread.id
							};
						}
					} else if (admission.strength !== "self") {
						if (await resolveEffectiveTicketPolicy(admittedThread.channelId, admittedThread.id, (id) => chat.loadConfig(id)) === "require_approval") {
							if (!await hasTicketApprovalGrant(admittedThread.channelId, {
								projectId: project.id,
								triggerId: admission.triggerId,
								threadId: admittedThread.id
							})) throw new Error(`触发 ${source} 来自群聊被动监听（inferred），当前策略为 require_approval，未经人工确认不能直接路由给项目编排。`);
							consumeChatApproval = {
								channelId: admittedThread.channelId,
								triggerId: admission.triggerId,
								threadId: admittedThread.id
							};
						}
					}
				} else if (!isReadOnlyQuery && !ticketAllowed(admission.strength, (await setting.load()).inferred)) throw new Error(`触发 ${source} 没有 @ bot，只是 inferred 候选，当前 inferred 模式不是 auto：只能做分诊记录，不能路由给项目编排执行。`);
			}
		}
		const prefix = args.workflow ? `[workflow:${args.workflow}] ` : "";
		const messageBody = isReadOnlyQuery ? `[只读查询模式：严格只读，禁止建票、禁止调用 create_worker/send、禁止修改本地文件或远端 issue/PR 状态，禁止读取或输出任何凭据/密钥/.env 及他人私聊；查清后请通过 send_channel（purpose: "answer"）答复原触发]\n\n${args.message}` : args.message;
		const row = await db.inbox.enqueue({
			type: "manager",
			projectId: project.id,
			mainAgentId: identity.mainAgentId ?? thread?.mainAgentId ?? null,
			origin: "orchestrator",
			kind: "notice",
			title: `${prefix}${args.title?.trim() || thread?.title || "项目工作流"}`,
			message: messageBody,
			threadId: thread?.id ?? null,
			triggerId: trigger?.id ?? null
		});
		if (consumeChatApproval) await consumeTicketApprovalGrant(consumeChatApproval.channelId, {
			projectId: project.id,
			triggerId: consumeChatApproval.triggerId,
			threadId: consumeChatApproval.threadId
		});
		return `queued ${args.workflow ?? "workflow"} → manager · project=${refs.short("p", project.id)} · ${refs.short("i", row.id)}`;
	}
});
// src/ai/orchestrator/tools/ticket.ts
const create_ticket$1 = defineTool({
	name: "create_ticket",
	description: "开一张票。任务一旦存在，projectId 就必须确定。同一话题可以有多张票；订阅消息仍由相关活票判断归属，只有它们都交回或确认无人占有后才由你重评建票。没 @ bot 的触发只是 inferred 候选，inferred 模式不是 auto 时会被拒绝，除非由管理员在会话里明确要求开工并传入经数据校验的 authorizedBy；inferred 为 auto 时，未入库但形式合法的来源话题会先登记再建票；聊天群聊被动触发（require_approval）须先经 ask_user(approval) 获批；strength 为 self（你自己开的 issue）不是 inferred，不受这条限制。",
	parameters: {
		title: {
			type: "string",
			required: true,
			description: "一句话说清目标，用发起方的语言，不要附实现方案。"
		},
		projectId: {
			type: "string",
			required: true,
			description: "这张票归哪个项目。"
		},
		threadIds: {
			type: "array",
			items: { type: "string" },
			required: true,
			description: "触发这张票的话题，至少一条。最早那条是「触发来源」。"
		},
		issueRefs: issueRefs$1,
		description: {
			type: "string",
			description: "只写目标与约束，并把分诊结论、已确认的取舍和相关上下文随票带走，让项目编排不用重新猜；不写实现方案。没有可省略。"
		},
		triggerId: {
			type: "string",
			description: "引起这张票的触发，取邮件里的 triggerId。省略时按 threadIds 里最新的一条触发判准入强度。"
		},
		authorizedBy: {
			type: "string",
			description: "人明确要求开工时，填这个人的身份（GitHub 登录名或渠道用户名）。只有它匹配设置里配置的管理员，非 explicit 且 inferred 不是 auto 的触发才允许建票；填了但不是管理员会直接拒绝。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "建票回执与 Issue 校验明细；未建票时保留 issueRefs 与 errors。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role !== "orchestrator") throw new Error("仅主编排可调用");
		const refs = await references.load(identity);
		const { projectId, threadIds, triggerId } = resolveSources(refs, args);
		const settings = await setting.load();
		const admission = await latestTriggerStrength(threadIds, triggerId);
		const trigger = admission ? await db.trigger.findById(admission.triggerId) : void 0;
		if (triggerId !== void 0 && (!trigger || trigger.id !== triggerId || !threadIds.includes(trigger.threadId))) throw new Error("触发不存在或不属于指定来源话题");
		requireMeshSource(threadIds, trigger?.threadId);
		await requireMeshProject(threadIds, projectId);
		const thread = trigger ? await db.thread.findById(trigger.threadId) : threadIds[0] ? await db.thread.findById(threadIds[0]) : void 0;
		const needsAuthorization = Boolean(admission) && ticketAuthorizationRequired(admission.strength, settings.inferred);
		const authorized = needsAuthorization && args.authorizedBy !== void 0 ? await isChannelAdministrator(trigger?.channelId ?? thread?.channelId ?? "", args.authorizedBy) : false;
		if (needsAuthorization && args.authorizedBy !== void 0 && !authorized) throw new Error(`authorizedBy "${args.authorizedBy}" 不是管理员，不能作为开工授权。请让人在 issue 上 @ bot 一次，或先把该身份加入管理员名单。`);
		let approvalChannel;
		let approvalGrant;
		if (admission) {
			const source = refs.short("tr", admission.triggerId);
			if (thread?.kind === "chat" && isChatChannelId(thread.channelId)) {
				if (Boolean(trigger?.mentioned) && admission.strength !== "self") {
					if (admission.strength !== "explicit") {
						approvalGrant = await findTicketApprovalGrant(thread.channelId, {
							projectId,
							triggerId: admission.triggerId,
							threadId: thread.id,
							threadIds
						});
						if (!approvalGrant) {
							if ((trigger ? await resolveChatTriggerAuthority(trigger, thread) : null)?.canPropose) throw new Error(`触发 ${source} 的发送者为普通成员，需管理员批准后才能建单派活。请先调用 ask_user（带上 triggerId: "${source}" 与 approval: { title, projectId, summary }）发起审批确认，待管理员批准后再调用 create_ticket。`);
							throw new Error(`触发 ${source} 的发送者不是管理员且当前权限档位不允许发起建单提案：只能正常聊天或礼貌婉拒，不得建票，也不要发起建单审批卡片。如需干活，请提示由管理员亲自 @ 发起。`);
						}
					}
				} else if (admission.strength !== "self") {
					if (await resolveEffectiveTicketPolicy(thread.channelId, thread.id, (id) => chat.loadConfig(id)) === "require_approval") {
						approvalGrant = await findTicketApprovalGrant(thread.channelId, {
							projectId,
							triggerId: admission.triggerId,
							threadId: thread.id,
							threadIds
						});
						if (!approvalGrant) throw new Error(`触发 ${source} 来自群聊被动监听（inferred），当前建单策略为 require_approval，未经人工确认不能直接建票。请先调用 ask_user（带上 triggerId: "${source}" 与 approval: { title, projectId, summary }）发起建单确认，待收到批准回复后再调用 create_ticket。`);
					}
				}
				approvalChannel = thread.channelId;
			} else if (!ticketAllowed(admission.strength, settings.inferred, authorized)) throw new Error(`触发 ${source} 没有 @ bot，只是 inferred 候选，当前 inferred 模式不是 auto：只能做分诊记录，不能建票。要开工请让人 @ bot 一次，或由管理员在会话里明确要求开工并传入 authorizedBy；也可以在设置里把 inferred 改成 auto。你自己开的 issue 强度是 self，不走这条限制。`);
		}
		let basis = "manual";
		let actorName = null;
		let actorId = null;
		if (authorized) {
			basis = "approval";
			actorName = args.authorizedBy.trim();
			actorId = actorName.toLowerCase();
		} else if (admission && trigger) {
			if (admission.strength === "self") basis = "self";
			else if (approvalGrant) {
				basis = "approval";
				actorName = approvalGrant.approvedBy;
				actorId = approvalGrant.approvedActorId ?? (approvalGrant.approvedOrigin === "web" ? "web" : approvalGrant.approvedBy);
			} else if (admission.strength === "explicit") basis = trigger.mentioned ? "admin_mention" : "subscribed_follow";
			else basis = "inferred";
		}
		const prepared = await authorization.prepareGrant({
			channelId: trigger?.channelId ?? thread?.channelId ?? "",
			basis,
			projectId,
			threadIds,
			triggerId: trigger?.id ?? null,
			threadId: trigger?.threadId ?? threadIds[0] ?? null,
			actorName,
			actorId
		});
		const result = await ticketIssues.create({
			projectId,
			title: args.title,
			threadIds,
			description: args.description,
			issueRefs: args.issueRefs,
			inferred: settings.inferred,
			authorization: prepared,
			mainAgentId: identity.mainAgentId
		});
		if (!("id" in result)) return formatTicketCreated(refs, result);
		const createdFrom = trigger?.id ?? admission?.triggerId;
		if (createdFrom) await triggerRouting.recordTicket(createdFrom, result.id, (/* @__PURE__ */ new Date()).toISOString());
		if (approvalChannel && trigger) await consumeTicketApprovalGrant(approvalChannel, {
			projectId,
			triggerId: trigger.id,
			threadId: trigger.threadId,
			threadIds
		});
		return formatTicketCreated(refs, {
			...result,
			warning: issueWarning(result.issueRefs, args.title, args.description, trigger?.text)
		});
	}
});
const list_ticket$1 = defineTool({
	name: "list_ticket",
	description: "列全部任务，可跨项目筛选。判重、找某张票的现状都靠它。",
	parameters: {
		status: {
			type: "string",
			enum: [
				"queued",
				"running",
				"idle",
				"review",
				"done",
				"completed",
				"cancelled"
			],
			description: "只看某个状态；省略表示不含已终态的票。"
		},
		projectId: {
			type: "string",
			description: "只看某个项目的票。省略表示所有项目。"
		},
		attentionOnly: {
			type: "boolean",
			description: "true 时只返回存在指向它的 pending ask 的票 —— 也就是需要人介入的那些。"
		},
		response_format: responseFormat
	},
	output: {
		schema: {
			type: "string",
			description: "任务列表；detailed 返回完整 JSON。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role !== "orchestrator" && identity.role !== "reception") throw new Error("仅前台接待或主编排可调用");
		const refs = await references.load(identity);
		const projectId = args.projectId && refs.resolve("p", args.projectId);
		const tickets = await db.ticket.listFiltered({
			...args.status !== void 0 ? { status: args.status } : {},
			...args.attentionOnly !== void 0 ? { attentionOnly: args.attentionOnly } : {},
			...identity.mainAgentId ? { mainAgentId: identity.mainAgentId } : {},
			projectId
		});
		const rows = await Promise.all(tickets.map(async (ticket) => ({
			...ticket,
			followups: await triggerRouting.ticketFollowupsCompact(ticket.id)
		})));
		if (wantsDetailed(args.response_format)) return shortJson(refs, rows);
		return formatTicketList(refs, rows);
	}
});
// src/ai/orchestrator/index.ts
const orchestrator = definePreset({
	id: "orchestrator",
	name: "主编排",
	instruction: composePrompt("orchestrator"),
	order: 4,
	tools: [
		read_channel,
		send_channel,
		react_channel,
		answer,
		read_mailbox,
		inbox_list,
		inbox_kill,
		ask_user,
		get_chat_observer,
		update_chat_observer,
		request_group_preset_change,
		memory_list,
		memory_upsert,
		memory_delete,
		supervisor_list,
		create_supervisor,
		close_supervisor,
		attach_tickets_to_supervisor,
		detach_tickets_from_supervisor,
		list_ticket$1,
		create_ticket$1,
		dispatch_ticket,
		note_ticket,
		triage_thread,
		attach_thread_to_ticket,
		unlink_thread,
		link_context_thread,
		unlink_context_thread,
		delegate_manager
	],
	plugins: [
		agentInstructions,
		compaction,
		commandGoal,
		skillFilesystem,
		timeContext,
		toolFsRead,
		toolFsSearch,
		toolPresent,
		toolSchedule,
		toolSkill,
		toolTodo,
		toolWeb
	]
});
// src/ai/reception/tools/delegate.ts
const delegate_to_orchestrator = defineTool({
	name: "delegate_to_orchestrator",
	description: "把需要深度思考、只读排查仓库/查 issue/PR、建单派工或跨项目协调的事项异步转交给同主代理的后台主编排（orchestrator）。普通聊天、寒暄、简单问答、查工单进度和无权限越权婉拒不要转交，由你直接秒回。",
	parameters: {
		summary: {
			type: "string",
			required: true,
			description: "一句话标题，概括要后台主编排处理的任务或问题。"
		},
		details: {
			type: "string",
			required: true,
			description: "完整背景、用户原始诉求、已确认约束和必要上下文，避免后台重复追问。"
		},
		triggerId: {
			type: "string",
			description: "来源聊天触发 ID（若有请务必传入，便于后台按触发溯源与建单准入校验）。"
		},
		threadId: {
			type: "string",
			description: "来源话题 ID（省略时自动从 triggerId 解析）。"
		},
		projectId: {
			type: "string",
			description: "已知目标项目 ID（可选）。"
		},
		ticketId: {
			type: "string",
			description: "已知关联工单 ID（可选）。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "已投递给后台主编排的邮件 ID 与状态 JSON。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role !== "reception") throw new Error("仅前台接待可调用 delegate_to_orchestrator");
		const refs = await references.load(identity);
		const rawTriggerId = args.triggerId?.trim();
		const resolvedTriggerId = rawTriggerId ? refs.resolve("tr", rawTriggerId) : "";
		const trigger = resolvedTriggerId ? await db.trigger.findById(resolvedTriggerId) : null;
		if (rawTriggerId && !trigger) throw new Error("来源触发不存在");
		const rawThreadId = args.threadId?.trim();
		const threadId = (rawThreadId ? refs.resolve("th", rawThreadId) : "") || trigger?.threadId || null;
		const thread = threadId ? await db.thread.findById(threadId) : null;
		if (trigger && thread?.kind === "chat" && isChatChannelId(thread.channelId) && Boolean(trigger.mentioned)) {
			const authority = await resolveChatTriggerAuthority(trigger, thread);
			if (authority && !authority.canReadRepo && !authority.canPropose && !authority.canDispatch) throw new Error(`触发 ${trigger.id} 的发送者当前权限档位为仅聊天（canReadRepo=false, canPropose=false），不得委派后台查仓库或建单：请直接自然回复或婉拒。`);
		}
		const mainAgentId = identity.mainAgentId ?? thread?.mainAgentId ?? "default";
		const title = args.summary.trim();
		const body = args.details.trim();
		if (!title || !body) throw new Error("summary 和 details 不能为空");
		const row = await db.inbox.enqueue({
			id: `supermesh:delegate:${trigger?.id ?? randomUUID()}`,
			type: "orchestrator",
			origin: "reception",
			kind: trigger ? "trigger" : "notice",
			mainAgentId,
			projectId: args.projectId?.trim() || thread?.projectId || null,
			ticketId: args.ticketId?.trim() || null,
			triggerId: trigger?.id ?? null,
			threadId,
			title,
			message: `[前台委派] ${title}\n\n${body}`
		});
		inbox.deliver().catch(() => void 0);
		return JSON.stringify({
			id: row.id,
			target: "orchestrator",
			mainAgentId,
			status: "queued"
		});
	}
});
// src/ai/reception/index.ts
const reception = definePreset({
	id: "reception",
	name: "前台接待",
	instruction: composePrompt("reception"),
	order: 3,
	tools: [
		read_channel,
		send_channel,
		react_channel,
		answer,
		read_mailbox,
		inbox_list,
		inbox_kill,
		ask_user,
		delegate_to_orchestrator,
		list_ticket$1,
		get_chat_observer,
		update_chat_observer,
		request_group_preset_change,
		memory_list,
		memory_upsert,
		memory_delete
	],
	plugins: [
		agentInstructions,
		compaction,
		skillFilesystem,
		timeContext,
		toolSchedule,
		toolSkill,
		toolWeb
	]
});
// src/ai/supervisor/tools/index.ts
const list_ticket = defineTool({
	name: "list_ticket",
	description: "列自己关联的工单及其进度。每次醒来先看它 —— 不要只信收件箱里那一条转述。",
	parameters: { response_format: responseFormat },
	output: {
		schema: {
			type: "string",
			description: "关联工单列表；detailed 返回完整 JSON。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role !== "supervisor" || !identity.supervisorId) throw new Error("仅 Supervisor 可调用");
		const links = await db.supervisorTicket.listBySupervisor(identity.supervisorId);
		const tickets = await Promise.all(links.map(async (link) => {
			const ticket = await db.ticket.findById(link.ticketId);
			if (!ticket) throw new Error("关联工单不存在");
			return {
				...ticket,
				attention: (await db.inbox.listByTicket(ticket.id)).some(isOpenAsk)
			};
		}));
		const refs = await references.load(identity);
		if (wantsDetailed(args.response_format)) return shortJson(refs, tickets);
		return formatTicketList(refs, tickets);
	}
});
const create_ticket = defineTool({
	name: "create_ticket",
	description: "在某个项目下开一张票。工单会自动挂到你这个 supervisor 下，受你协调。",
	parameters: {
		title: {
			type: "string",
			required: true,
			description: "一句话说清要做什么，用发起方的语言。不要加需求、验收标准或实现建议。"
		},
		projectId: {
			type: "string",
			required: true,
			description: "这张票归哪个项目。"
		},
		threadIds: {
			type: "array",
			items: { type: "string" },
			required: true,
			description: "触发这张票的话题，至少一条。最早那条是「触发来源」。"
		},
		issueRefs: issueRefs$1,
		description: {
			type: "string",
			description: "需求正文，没有就省略。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "建票回执与 Issue 校验明细；未建票时保留 issueRefs 与 errors。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role !== "supervisor" || !identity.supervisorId) throw new Error("仅 Supervisor 可调用");
		const refs = await references.load(identity);
		const { projectId, threadIds } = resolveSources(refs, args);
		if (!threadIds.length) throw new Error("建票至少要有一条来源话题");
		for (const threadId of threadIds) if (!await db.thread.findById(threadId)) throw new Error("来源话题不存在");
		const project = await db.project.findById(projectId);
		if (!project) throw new Error("项目不存在");
		if (!project.enabled) throw new Error("项目未启用");
		await requireMeshProject(threadIds, projectId);
		const ticket = await ticketIssues.create({
			projectId,
			title: args.title,
			threadIds,
			description: args.description,
			issueRefs: args.issueRefs
		});
		if (!("id" in ticket)) return formatTicketCreated(refs, ticket);
		const admission = await latestTriggerStrength(threadIds);
		if (admission) await triggerRouting.recordTicket(admission.triggerId, ticket.id, (/* @__PURE__ */ new Date()).toISOString());
		await db.supervisorTicket.link(identity.supervisorId, ticket.id, (/* @__PURE__ */ new Date()).toISOString());
		return formatTicketCreated(refs, {
			...ticket,
			warning: issueWarning(ticket.issueRefs, args.title, args.description)
		});
	}
});
const link_dependency_ticket = defineTool({
	name: "link_dependency_ticket",
	description: "记一条跨项目前置依赖。方向是「后来的指向先要做的」。别只记在脑子里 —— 你随时可能被重启。",
	parameters: {
		ticketId: {
			type: "string",
			required: true,
			description: "要等的那张票。"
		},
		dependsOn: {
			type: "string",
			required: true,
			description: "必须先做完的那张票。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "单行回执：依赖方向已记录。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role !== "supervisor" || !identity.supervisorId) throw new Error("仅 Supervisor 可调用");
		const tickets = await Promise.all([args.ticketId, args.dependsOn].map((id) => db.ticket.findById(id)));
		if (tickets.some((ticket) => !ticket)) throw new Error("工单不存在");
		await requireScope(identity.supervisorId, tickets.map((ticket) => ticket.projectId));
		await db.ticket.requireOpen(args.ticketId);
		if (args.ticketId === args.dependsOn) throw new Error("工单不能依赖自己");
		await db.ticketLink.link(args.ticketId, args.dependsOn, "depends", (/* @__PURE__ */ new Date()).toISOString());
		return `linked ${args.ticketId} -[depends]-> ${args.dependsOn}`;
	}
});
const link_ticket = defineTool({
	name: "link_ticket",
	description: "记一条相关性关联：两张票有关，但谁都不等谁。限你协调范围内的项目之间。",
	parameters: {
		ticketId: {
			type: "string",
			required: true,
			description: "发起关联的票。"
		},
		relatedId: {
			type: "string",
			required: true,
			description: "被指向的那张票。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "单行回执：相关性关联已记录。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role !== "supervisor" || !identity.supervisorId) throw new Error("仅 Supervisor 可调用");
		if (args.ticketId === args.relatedId) throw new Error("工单不能关联自己");
		const tickets = await Promise.all([args.ticketId, args.relatedId].map((id) => db.ticket.findById(id)));
		if (tickets.some((ticket) => !ticket)) throw new Error("工单不存在");
		await requireScope(identity.supervisorId, tickets.map((ticket) => ticket.projectId));
		await db.ticketLink.link(args.ticketId, args.relatedId, "relates", (/* @__PURE__ */ new Date()).toISOString());
		return `linked ${args.ticketId} ↔ ${args.relatedId} · relates`;
	}
});
/** 票所属项目必须落在这个 supervisor 的协调范围内（即它已关联票涉及的项目）。 */
async function requireScope(supervisorId, projectIds) {
	const links = await db.supervisorTicket.listBySupervisor(supervisorId);
	const tickets = await Promise.all(links.map((link) => db.ticket.findById(link.ticketId)));
	const scope = new Set(tickets.filter(Boolean).map((ticket) => ticket.projectId));
	for (const projectId of projectIds) if (!scope.has(projectId)) throw new Error("该项目还不在你的协调范围内：先用 create_ticket 在那个项目建票，票会自动挂到名下并带上它的项目");
}
const report$1 = defineTool({
	name: "report",
	description: "报给主编排，不等答复。",
	parameters: {
		state: {
			type: "string",
			enum: [
				"progress",
				"ready",
				"failed",
				"dropped"
			],
			required: true,
			description: "progress 在跑 / ready 做完了 / failed 失败了 / dropped 不用做了。"
		},
		summary: {
			type: "string",
			required: true,
			description: "一句话摘要。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "单行回执：已记录状态。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role !== "supervisor" || !identity.supervisorId) throw new Error("仅 Supervisor 可调用");
		await db.inbox.enqueue({
			type: "orchestrator",
			supervisorId: identity.supervisorId,
			origin: "supervisor",
			kind: "notice",
			title: args.state,
			message: args.summary
		});
		return `recorded · ${args.state}`;
	}
});
const ask$1 = defineTool({
	name: "ask",
	description: "问主编排，这条线停下等答复。要加人、加项目、或需要上级拍板时用它。",
	parameters: { question: {
		type: "string",
		required: true,
		description: "要主编排回答的问题，一句话说清。"
	} },
	output: {
		schema: {
			type: "string",
			description: "单行回执：已排队给主编排的 ask 短 id。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role !== "supervisor" || !identity.supervisorId) throw new Error("仅 Supervisor 可调用");
		const refs = await references.load(identity);
		const row = await db.inbox.enqueueAsk({
			type: "orchestrator",
			supervisorId: identity.supervisorId,
			origin: "supervisor",
			kind: "ask",
			message: args.question
		});
		return `queued ask ${refs.short("i", row.id)} → orchestrator`;
	}
});
// src/ai/index.ts
const agents = {
	reception,
	manager,
	orchestrator,
	supervisor: definePreset({
		id: "supervisor",
		name: "临时协调者",
		instruction: composePrompt("supervisor"),
		order: 6,
		tools: [
			read_channel,
			answer,
			read_mailbox,
			inbox_list,
			inbox_kill,
			dispatch_ticket,
			note_ticket,
			list_ticket,
			report$1,
			ask$1,
			link_dependency_ticket,
			link_ticket,
			create_ticket
		],
		plugins: [
			agentInstructions,
			compaction,
			commandGoal,
			skillFilesystem,
			timeContext,
			toolBash,
			toolRegistryPtc,
			toolFs,
			toolFsSearch,
			toolJobs,
			toolPresent,
			toolPwsh,
			toolSkill,
			toolTodo,
			toolWeb
		]
	})
};
// src/ai/worker/legacy.ts
/**
* 0.0.25 及更早的 Worker 会话把 `worker` 记在会话头上；预设删掉后，官方恢复会话
* 会在 `agent-preset/not-found` 上失败。这份旧组合只用于恢复旧会话，新 Worker
* 仍按设置继承预设或跟随宿主默认，不会选中它。
*/
const legacyWorkerPreset = {
	id: "worker",
	plugins: [
		agentInstructions,
		compaction,
		commandGoal,
		delegation,
		skillFilesystem,
		timeContext,
		toolBash,
		toolRegistryPtc,
		toolFs,
		toolFsSearch,
		toolJobs,
		toolPresent,
		toolPwsh,
		toolSkill,
		toolTodo,
		toolWeb
	]
};
// src/ai/presets.ts
/**
* 插件注册的全部预设：三个角色预设，以及只用于恢复 0.0.25 Worker 会话的兼容预设。
* 兼容预设与角色预设一样注册，但客户端新会话选择器不会展示它。
*/
const presets = [...Object.values(agents).map((definition) => definition.preset), legacyWorkerPreset];
// src/service/forge.evidence.ts
/** 直接把命令交给 shell 的工具；程序模式下 `run_code` 里也可能直跑子进程，同样留证据。 */
const SHELL_TOOLS = /* @__PURE__ */ new Set(["bash", "pwsh"]);
const PROGRAM_TOOLS = /* @__PURE__ */ new Set(["run_code"]);
const CREATE = /\b(?:glab\s+mr\s+(?:create|new)|gh\s+pr\s+(?:create|new))\b/;
const PUSH = /\bgit(?:\s+(?:-[Cc]\s+\S+|--[\w-]+(?:=\S+)?))*\s+push\b/;
const SPAWN_PUSH = /\b(?:execFile|execFileSync|spawn|spawnSync)\s*\(\s*['"`]git['"`]\s*,\s*\[[^\]]*?['"`]push['"`]/;
const SPAWN_CREATE = /\b(?:execFile|execFileSync|spawn|spawnSync)\s*\(\s*['"`](?:gh|glab)['"`]\s*,\s*\[[^\]]*?['"`](?:pr|mr)['"`]\s*,\s*['"`](?:create|new)['"`]/;
const TARGET = /^To (\S+)$/;
const REF = /^ [ +*=] (\[[^\]]+\]|\S+) +\S+ -> (\S+)(?: \(.*\))?$/;
const CHANGE_REQUEST_URL = /\bhttps?:\/\/[^\s"'<>]+?\/(?:merge_requests|pull)\/\d+(?![\w-])/g;
/**
* 读 `git push` 输出里被推上去的分支。每条引用行归属最近一条 `To <remote>`，
* 被拒绝、被删除的引用和新标签不算 —— 它们不会开出变更请求。
*/
function pushedBranches(text) {
	const pushed = [];
	let remote;
	for (const line of text.split(/\r?\n/)) {
		const target = TARGET.exec(line);
		if (target) {
			remote = target[1];
			continue;
		}
		const ref = REF.exec(line);
		if (!remote || !ref) continue;
		const [, summary = "", destination = ""] = ref;
		if (summary === "[new tag]") continue;
		const branch = destination.startsWith("refs/heads/") ? destination.slice(11) : destination;
		if (branch.startsWith("refs/")) continue;
		if (!pushed.some((entry) => entry.remote === remote && entry.branch === branch)) pushed.push({
			remote,
			branch
		});
	}
	return pushed;
}
/** 取命令输出里的变更请求地址，保持首次出现的顺序。 */
function changeRequestUrls(text) {
	return [...new Set(text.match(CHANGE_REQUEST_URL) ?? [])];
}
/**
* 从会话日志里取属于这个仓库的 GitHub 证据：`gh pr create` 打印的 PR 地址，
* 以及推到这个仓库的分支。官方 forge-session 投影只认 `tool/call` 里的
* `bash` / `pwsh`，Worker 在程序模式下用 `run_code` 调 shell 时它一条都看不到，
* 所以 GitHub 与 GitLab 共用同一份 shell 证据。
*
* @param events - Worker 会话的完整事件。
* @param repository - 项目仓库全名，小写 `owner/name`。
*/
function githubEvidence(events, repository) {
	const evidence = shellEvidence(events);
	const pushed = evidence.branches.flatMap((entry) => {
		const remote = resource$1.of(entry.remote);
		return remote === null ? [] : [{
			entry,
			remote
		}];
	});
	return {
		urls: evidence.urls.filter((url) => pullRepositoryOf(url) === repository),
		branches: pushed.filter((item) => item.remote === repository).map((item) => item.entry),
		forks: pushed.filter((item) => item.remote !== repository).map((item) => item.entry),
		pushed: evidence.pushed
	};
}
function pullRepositoryOf(url) {
	try {
		const target = resource$1.parse(url);
		return target.kind === "pull" ? target.repository : null;
	} catch {
		return null;
	}
}
/**
* 从会话日志里取 Worker 自己留下的开单证据：机器人身份执行的 `glab mr create` /
* `gh pr create` 打印的地址，以及 `git push` 推上去的分支。只认工具调用本身成功的结果。
*
* 三种调用形态都要认，Worker 换模式时不能丢绑定：
* - 标准模式：模型直接调 `pwsh` / `bash`，命令在 `tool/call` 里；
* - 程序模式调用工具：模型在 `run_code` 里调 `tools.pwsh(...)`，命令在 `tool/ptc-dispatch` 里；
* - 程序模式直跑子进程：模型在 `run_code` 里用 `execSync` / `spawn` 执行命令，
*   命令只在 `run_code` 的代码文本里，结果在同一个 `tool/result` 里。
*/
function shellEvidence(events) {
	const pending = /* @__PURE__ */ new Map();
	const urls = [];
	const branches = [];
	let pushed = false;
	for (const event of events) {
		if (event.type === "turn/end") {
			pending.clear();
			continue;
		}
		const call = shellCall(event);
		if (call) {
			const creates = CREATE.test(call.command) || SPAWN_CREATE.test(call.command);
			const pushes = PUSH.test(call.command) || SPAWN_PUSH.test(call.command);
			if (!creates && !pushes) continue;
			if (pushes) pushed = true;
			const previous = pending.get(call.key);
			pending.set(call.key, {
				urls: creates || Boolean(previous?.urls),
				pushes: pushes || Boolean(previous?.pushes)
			});
			continue;
		}
		if (event.type !== "tool/result") continue;
		const { message } = event.data;
		const evidence = pending.get(message.toolCallId);
		if (!evidence) continue;
		pending.delete(message.toolCallId);
		if (message.isError === true) continue;
		const text = message.content.flatMap((block) => block.type === "text" ? [block.text] : []).join("\n");
		if (evidence.urls) urls.push(...changeRequestUrls(text));
		if (evidence.pushes) branches.push(...pushedBranches(text));
	}
	return {
		urls: [...new Set(urls)],
		branches: branches.filter((entry, index) => branches.findIndex((other) => other.remote === entry.remote && other.branch === entry.branch) === index),
		pushed
	};
}
/** 直接调用的 shell 工具、run_code 里代理调用的同一个工具、以及 run_code 里直跑的子进程都算一次 shell 调用。 */
function shellCall(event) {
	if (event.type === "tool/call") {
		const program = PROGRAM_TOOLS.has(event.data.name);
		if (!program && !SHELL_TOOLS.has(event.data.name)) return null;
		const command = program ? codeOf(event.data.arguments) : commandOf(event.data.arguments);
		return command === void 0 ? null : {
			key: event.data.callId,
			name: event.data.name,
			command
		};
	}
	if (event.type === "tool/ptc-dispatch") {
		if (!SHELL_TOOLS.has(event.data.name)) return null;
		const command = commandOf(event.data.arguments);
		return command === void 0 ? null : {
			key: event.data.rootCallId,
			name: event.data.name,
			command
		};
	}
	return null;
}
function argumentsOf(raw) {
	let parsed = raw;
	if (typeof raw === "string") try {
		parsed = JSON.parse(raw);
	} catch {
		return;
	}
	return typeof parsed === "object" && parsed !== null ? parsed : void 0;
}
function commandOf(raw) {
	const command = argumentsOf(raw)?.command;
	return typeof command === "string" ? command : void 0;
}
function codeOf(raw) {
	const code = argumentsOf(raw)?.code;
	return typeof code === "string" ? code : void 0;
}
// src/service/forge.ts
/** 已经补挂过的票：同一个运行时里不重复读会话日志。 */
const reconciled = /* @__PURE__ */ new Set();
/** 确认过不是 Worker 的会话：主编排、项目编排的每条工具结果都查一次库没有意义。 */
const outsiders = /* @__PURE__ */ new Set();
const forge = defineService({
	/**
	* Worker 会话里出现开单证据时把变更请求挂到票上。
	* 分支名是模型的自由发挥，不能当唯一依据；这里读的是会话自己的 shell 结果。
	*/
	async observe(source, event) {
		if (event.type !== "tool/result" && event.type !== "turn/end") return;
		if (outsiders.has(source.id)) return;
		try {
			const worker = await db.worker.findById(source.id);
			if (!worker) {
				outsiders.add(source.id);
				return;
			}
			const ticket = await db.ticket.findById(worker.ticketId);
			if (!ticket || ticket.prUrl || [
				"done",
				"completed",
				"cancelled"
			].includes(ticket.status)) return;
			const project = await db.project.findById(ticket.projectId);
			if (!project?.enabled) return;
			reconciled.add(ticket.id);
			const bound = await attach(ticket, project, await evidenceOf(source, project, worker.branch ?? null, event.type === "turn/end", true));
			if (!bound.ok && bound.reason === "owned") getServerContext(server).logger.warn("supermesh: forge binding for %s refused: change request already owned by %s", ticket.id, bound.owner);
		} catch (error) {
			getServerContext(server).logger.warn("supermesh: forge binding failed for %s: %s", source.id, error instanceof Error ? error.message : String(error));
		}
	},
	/** 补挂历史票：Worker 早就开过 PR，但当时没挂上。每个运行时每张票只补一次。 */
	async reconcile() {
		for (const ticket of await db.ticket.listOpen()) {
			if (ticket.prUrl || reconciled.has(ticket.id)) continue;
			if (ticket.status !== "idle" && ticket.status !== "review") continue;
			reconciled.add(ticket.id);
			const worker = (await db.worker.listByTicket(ticket.id)).at(-1);
			const project = await db.project.findById(ticket.projectId);
			if (!worker || !project?.enabled) continue;
			const source = await session.instance(worker.id);
			if (!source) continue;
			try {
				await attach(ticket, project, await evidenceOf(source, project, worker.branch ?? null, true, false));
			} catch (error) {
				getServerContext(server).logger.warn("supermesh: forge backfill failed for %s: %s", ticket.id, error instanceof Error ? error.message : String(error));
			}
		}
	},
	/**
	* Worker 在 report 里带上的变更请求地址：会话证据链漏掉时靠它兜底挂票。
	* 地址必须属于这张票的项目仓库，且这条变更请求还没被别的票认领，否则什么都不写。
	*/
	async bind(ticketId, url) {
		const target = url.trim();
		if (!target) return {
			ok: false,
			reason: "repository"
		};
		const ticket = await db.ticket.findById(ticketId);
		if (!ticket || [
			"done",
			"completed",
			"cancelled"
		].includes(ticket.status)) return {
			ok: false,
			reason: "closed"
		};
		if (ticket.prUrl === target) return { ok: true };
		const project = await db.project.findById(ticket.projectId);
		if (!project?.enabled || !await changeRequestOf(project, target)) return {
			ok: false,
			reason: "repository"
		};
		return attach(ticket, project, [target]);
	}
});
/**
* 官方 forge 会话把 `gh pr view` / `edit` / `checkout` 选中的 PR 记成 `referenced`，
* 那只是「看过」，不是这张票的活。只有 Worker 自己开出来的（`created`）
* 和按自己推的分支反查到的（`discovered`）才构成归属，`tracked` 同理不算。
*/
function ownedChangeRequestUrls(entries, repository) {
	return entries.filter((entry) => entry.origin === "created" || entry.origin === "discovered").map((entry) => entry.url).filter((url) => repository !== null && githubRepositoryOf(url) === repository);
}
/** 回合结束才回读整份会话日志；只有活着的会话才值得让官方按分支反查。 */
async function evidenceOf(source, project, branch, settled, live) {
	if (resource$1.of(project.remoteUrl)) return githubUrls(source, project, branch, settled, live);
	const site = await gitlab.site();
	if (settled && project.remoteUrl && resource.remote(project.remoteUrl, site)) return gitlabUrls(source, project, branch);
	return [];
}
/**
* GitHub 走官方 forge-session：绑定来自会话自己的 `gh pr create`、`gh pr view` 等
* 命令结果，以及推送后按分支反查到的打开状态 PR。官方投影只认 `tool/call` 里的
* `bash` / `pwsh`，Worker 在程序模式下用 `run_code` 调 shell 时它看不到，
* 所以再叠一份会话自己的 shell 证据；官方绑定在前，仍是权威来源。
*/
async function githubUrls(source, project, branch, settled, live) {
	const service = getServerContext(server).forgeSession;
	const repository = project.remoteUrl ? resource$1.of(project.remoteUrl) : null;
	const evidence = settled && repository ? githubEvidence((await session.history(source.id)).events, repository) : {
		urls: [],
		branches: [],
		forks: [],
		pushed: false
	};
	if (live && service) {
		for (const entry of evidence.branches) await service.discoverBranch(source, entry.remote, entry.branch);
		if (evidence.pushed && branch && project.remoteUrl) await service.discoverBranch(source, project.remoteUrl, branch);
	}
	const official = service && repository ? ownedChangeRequestUrls(service.changeRequests(source), repository) : [];
	const urls = [.../* @__PURE__ */ new Set([...official, ...evidence.urls])];
	if (urls.length || !repository) return urls;
	for (const entry of [...evidence.branches, ...evidence.forks]) {
		const head = resource$1.of(entry.remote);
		if (!head) continue;
		for (const url of await openPullRequests(repository, head.split("/")[0], entry.branch).catch(() => [])) if (!urls.includes(url)) urls.push(url);
	}
	if (evidence.pushed && branch) {
		for (const url of await openPullRequestsByHead(repository, branch).catch(() => [])) if (!urls.includes(url)) urls.push(url);
	}
	return urls;
}
/** 按 head 分支查这个仓库里打开的 PR：push 之后没走 create 命令时，绑定只能靠这一步。 */
async function openPullRequests(repository, owner, branch) {
	const rows = await github.pages(`repos/${repository}/pulls?state=open&head=${encodeURIComponent(`${owner}:${branch}`)}`);
	const urls = [];
	for (const row of rows) {
		if (text(row.state) !== "open" || text(record(row.head).ref) !== branch) continue;
		const url = text(row.html_url);
		if (githubRepositoryOf(url) === repository && !urls.includes(url)) urls.push(url);
	}
	return urls;
}
/** head 的 owner 未知时（fork PR、直 spawn 的 push）只能列打开的 PR，再按 head 分支匹配。 */
async function openPullRequestsByHead(repository, branch) {
	const rows = await github.pages(`repos/${repository}/pulls?state=open`);
	const urls = [];
	for (const row of rows) {
		if (text(row.state) !== "open" || text(record(row.head).ref) !== branch) continue;
		const url = text(row.html_url);
		if (githubRepositoryOf(url) === repository && !urls.includes(url)) urls.push(url);
	}
	return urls;
}
function githubRepositoryOf(url) {
	try {
		const target = resource$1.parse(url);
		return target.kind === "pull" ? target.repository : null;
	} catch {
		return null;
	}
}
/**
* GitLab 没有官方 provider，按同一套证据自己做：`glab mr create` 打印的地址，
* 以及 `git push` 之后按源分支反查到的打开状态 MR。
*/
async function gitlabUrls(source, project, branch) {
	const site = await gitlab.site();
	const remote = project.remoteUrl ? resource.remote(project.remoteUrl, site) : null;
	if (!remote) return [];
	const scope = resource.source(remote);
	const { events } = await session.history(source.id);
	const evidence = shellEvidence(events);
	const urls = evidence.urls.filter((url) => gitlabScopeOf(url, site) === scope);
	const branches = new Set(evidence.branches.map((entry) => entry.branch));
	if (evidence.pushed && branch) branches.add(branch);
	for (const name of branches) for (const url of await openMergeRequests(site, scope, name)) if (!urls.includes(url)) urls.push(url);
	return urls;
}
function gitlabScopeOf(url, site) {
	try {
		const target = resource.parse(url, site);
		return target.kind === "pull" ? resource.source(target) : null;
	} catch {
		return null;
	}
}
async function openMergeRequests(site, scope, branch) {
	const repository = scope.slice(site.length + 1);
	if (!repository) return [];
	const { rows } = await gitlab.pages(site, `projects/${encodeURIComponent(repository)}/merge_requests?state=opened&source_branch=${encodeURIComponent(branch)}`);
	const urls = [];
	for (const row of rows) {
		if (row.state !== "opened" || row.source_branch !== branch || typeof row.web_url !== "string") continue;
		if (gitlabScopeOf(row.web_url, site) === scope) urls.push(row.web_url);
	}
	return urls;
}
/** report 兜底来的地址同样要过两道校验：属于这张票的项目仓库，且还没被别的票认领。 */
async function changeRequestOf(project, url) {
	const repository = resource$1.of(project.remoteUrl);
	if (repository) return githubRepositoryOf(url) === repository;
	const site = await gitlab.site();
	const remote = project.remoteUrl ? resource.remote(project.remoteUrl, site) : null;
	return remote !== null && gitlabScopeOf(url, site) === resource.source(remote);
}
/** 挂票并订阅 PR 话题：采集只轮询有票订阅的 PR，不建这条链接就永远等不到状态与结单。 */
async function attach(ticket, project, urls) {
	let refusal = {
		ok: false,
		reason: "repository"
	};
	for (const url of urls) {
		const current = await db.ticket.findById(ticket.id);
		if (!current) return {
			ok: false,
			reason: "closed"
		};
		if (current.prUrl) return current.prUrl === url ? { ok: true } : {
			ok: false,
			reason: "bound"
		};
		if (!await changeRequestOf(project, url)) {
			refusal = {
				ok: false,
				reason: "repository"
			};
			continue;
		}
		const threadId = await ensureThread(current, project, url);
		if (!threadId) continue;
		const claim = await db.ticket.claimPullRequest(current.id, threadId, url, now());
		if (claim.ok) return claim;
		refusal = claim;
	}
	return refusal;
}
async function ensureThread(ticket, project, url) {
	const repository = resource$1.of(project.remoteUrl);
	if (repository) {
		const target = resource$1.parse(url);
		if (target.kind !== "pull" || target.repository !== repository) return null;
		const refId = `${target.repository}:${target.number}`;
		const existing = await db.thread.findByRef("github", refId);
		if (existing) return existing.id;
		const at = now();
		return (await db.thread.record({
			id: `github:${refId}`,
			channelId: "github",
			refId,
			kind: "pull",
			title: `PR #${target.number}`,
			url: `https://github.com/${target.repository}/pull/${target.number}`,
			createdAt: at,
			updatedAt: at,
			projectId: ticket.projectId,
			triage: "claimed",
			triagedAt: at
		})).id;
	}
	const site = await gitlab.site();
	const remote = project.remoteUrl ? resource.remote(project.remoteUrl, site) : null;
	if (remote) {
		const scope = resource.source(remote);
		const target = resource.parse(url, site);
		if (target.kind !== "pull" || resource.source(target) !== scope) return null;
		const refId = `${resource.source(target)}:${target.kind}:${target.number}`;
		const existing = await db.thread.findByRef("gitlab", refId);
		if (existing) return existing.id;
		const at = now();
		return (await db.thread.record({
			id: `gitlab:${refId}`,
			channelId: "gitlab",
			refId,
			kind: "pull",
			title: `MR !${target.number}`,
			url: resource.url(target),
			createdAt: at,
			updatedAt: at,
			projectId: ticket.projectId,
			triage: "claimed",
			triagedAt: at
		})).id;
	}
	return null;
}
// src/ai/worker/tools/index.ts
const report = defineTool({
	name: "report",
	description: "报告进度。发完继续干活，不等回复。要对方动脑子的走 ask。",
	parameters: {
		state: {
			type: "string",
			enum: [
				"progress",
				"ready",
				"failed",
				"dropped"
			],
			required: true,
			description: "progress 在跑 / ready 干完了（有 PR 就进 review，没有就正常完成）/ failed 失败了 / dropped 不用做了。「我在等答复」不占状态位。"
		},
		summary: {
			type: "string",
			required: true,
			description: "一句话摘要，短。给机器和面板看，详细解释写正文。"
		},
		changeRequest: {
			type: "string",
			description: "变更请求的真实 Web 地址（GitHub PR / GitLab MR）。开完或接手 PR/MR 后带上，插件据此把票挂到变更请求上；不要编造。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "单行回执：已记录票号与状态。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role !== "worker" || !identity.workerId || !identity.ticketId) throw new Error("仅 Worker 可调用");
		const worker = await db.worker.findById(identity.workerId);
		if (!worker || worker.status === "ended") throw new Error("Worker 已结束");
		if (args.changeRequest !== void 0) {
			const bound = await forge.bind(identity.ticketId, args.changeRequest);
			if (!bound.ok) {
				const ticket = await db.ticket.findById(identity.ticketId);
				if (!ticket || [
					"done",
					"completed",
					"cancelled"
				].includes(ticket.status)) throw new Error("工单已结束");
				if (bound.reason === "owned") throw new Error(`这个变更请求已经绑定在 ${bound.owner} 上：一个 PR 只能属于一张票，不能同时挂到两张。`);
				throw new Error("changeRequest 不是这个项目仓库的 PR/MR 地址");
			}
		}
		await db.worker.reportProgress(worker.id, args.state, args.summary);
		return `recorded ${identity.ticketId} · ${args.state}`;
	}
});
const ask = defineTool({
	name: "ask",
	description: "问项目编排。发完这条工作线停下，等答案被 prompt 回来。不要一边问一边继续做。",
	parameters: { question: {
		type: "string",
		required: true,
		description: "要问的问题，一句话说清卡在哪。"
	} },
	output: {
		schema: {
			type: "string",
			description: "单行回执：已排队给项目编排的 ask 短 id。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (!identity) throw new Error("当前会话没有 Supermesh 身份");
		if (identity.role !== "worker" || !identity.workerId || !identity.ticketId) throw new Error("仅 Worker 可调用");
		const ticket = await db.ticket.requireOpen(identity.ticketId);
		const worker = await db.worker.findById(identity.workerId);
		if (!worker || worker.status === "ended") throw new Error("Worker 已结束");
		const refs = await references.load(identity);
		const row = await db.inbox.enqueueAsk({
			type: "manager",
			projectId: ticket.projectId,
			origin: "worker",
			kind: "ask",
			ticketId: ticket.id,
			workerId: worker.id,
			message: args.question
		});
		return `queued ask ${refs.short("i", row.id)} → manager`;
	}
});
// src/ai/worker/index.ts
const worker = {
	instruction: composePrompt("worker"),
	tools: [
		read_channel,
		hand_back_trigger,
		report,
		ask
	]
};
// src/events/agent-created.ts
function isOwnerPrompt(source) {
	if (source.kind !== "user" || !("rpcId" in source) || typeof source.rpcId !== "string") return false;
	const id = source.rpcId.trim();
	return !!id && !/^(?:supermesh|im|api):/.test(id) && !("principal" in source && source.principal !== void 0) && !("via" in source) && !("imOrigin" in source) && !("senderSessionId" in source);
}
function appendWorkerNotice(agent, text) {
	const message = createUserMessage({
		content: [{
			type: "text",
			text
		}],
		source: {
			kind: "supermesh-worker",
			form: "notice",
			summary: boundContextSummary(text)
		}
	});
	agent.session.append("user/message", message, { surfaceOp: "append" });
}
async function attachAgentSkills(ctx, agent, role) {
	await ctx.effect(async function* () {
		yield await agent.ctx.effect(() => skill.installChannels(agent.ctx, async () => {
			return (await session.resolve(agent.id))?.role === role && ctx.agents.get(agent.id) === agent;
		}), "supermesh:channel-skills");
		if (role === "worker") yield await agent.ctx.effect(() => skill.installRole(agent.ctx, "worker"), "supermesh:worker-skills");
	}, "supermesh:agent-skills");
}
async function injectMainAgentMemory(agent, mainAgentId) {
	const text = await memory.buildInjectionText(mainAgentId);
	if (!text) return;
	agent.inject(createUserMessage({
		content: [{
			type: "text",
			text
		}],
		source: {
			kind: "supermesh-memory",
			form: "context",
			summary: boundContextSummary("已注入主代理持久记忆（MEMORY.md）")
		}
	}));
}
async function handleAgentCreated(ctx, agent, source) {
	const role = await session.attach(agent);
	if (role === "worker") ctx.effect(() => agent.ctx.effect(() => {
		const disposers = [
			agent.ctx.on("agent/pre-step", async ({ messages, signal }, next) => {
				const step = await next();
				if (step.kind !== "enter" || signal.aborted) return step;
				const owner = messages.some(({ id, source }) => isOwnerPrompt(source) && step.messages.some((message) => message.id === id));
				const admission = await worker$1.resumeOnInput(agent, signal, owner);
				if (admission.allowed) return step;
				if (owner && admission.notice) appendWorkerNotice(agent, admission.notice);
				return { kind: "reject" };
			}),
			...worker.tools.map((tool) => agent.ctx.tools.register(tool)),
			agent.ctx.systemPrompt.section({
				name: "supermesh:worker",
				order: agent.ctx.systemPrompt.getSectionOrder("DEPLOYMENT_PERSONA_PREFIX") + 10,
				text: worker.instruction,
				interpolate: false
			})
		];
		return () => disposers.forEach((dispose) => dispose());
	}, "supermesh:worker-runtime"), "supermesh:agent-worker");
	else {
		const id = ctx.agentPresets.composedPreset(agent.ctx);
		const definition = agents[id];
		if (definition?.tools.length) ctx.effect(() => agent.ctx.effect(() => {
			const disposers = definition.tools.map((tool) => agent.ctx.tools.register(tool));
			return () => disposers.forEach((dispose) => dispose());
		}, "supermesh:tools"), "supermesh:agent-tools");
	}
	if (!role) return;
	await attachAgentSkills(ctx, agent, role);
	const identity = await session.resolve(agent.id);
	if (identity) await chatEnvironment.attach(agent, identity);
	const configured = await roleModel.resolveEffective(role, { mainAgentId: identity?.mainAgentId });
	if (configured) await roleModel.initialize(agent, configured).catch((error) => {
		ctx.logger.warn("supermesh: role model init failed for %s: %s", role, error instanceof Error ? error.message : String(error));
	});
	if (role === "worker") return;
	if ((role === "orchestrator" || role === "reception") && (!source || source === "startup" || source === "clear" || source === "compact")) await injectMainAgentMemory(agent, identity?.mainAgentId).catch((error) => {
		ctx.logger.warn("supermesh: memory injection failed for %s: %s", role, error instanceof Error ? error.message : String(error));
	});
	ctx.effect(() => agent.ctx.on("agent/status", ({ status }) => {
		if (status === "idle") inbox.notify(agent).catch((error) => ctx.logger.error(error));
	}), "supermesh:mailbox-notice");
	await inbox.notify(agent);
}
// src/events/session-event.ts
async function handleSessionEvent(source, event) {
	await forge.observe(source, event);
	await worker$1.observe(source, event);
	if (event.type === "compaction/end") {
		const identity = await session.resolve(source.id).catch(() => null);
		if (identity && (identity.role === "orchestrator" || identity.role === "reception")) {
			const live = await session.lookup(source.id).catch(() => null);
			if (live) await injectMainAgentMemory(live, identity.mainAgentId).catch(() => void 0);
		}
	}
}
// src/runtime/scheduler.ts
const RESERVED_KEYS = /* @__PURE__ */ new Set([
	"id",
	"cron",
	"status",
	"cronSource",
	"createdAt",
	"updatedAt",
	"lastRunAt",
	"lastError",
	"runCount",
	"hasHandler",
	"nextRunAt"
]);
const nowIso = () => (/* @__PURE__ */ new Date()).toISOString();
const messageOf = (err) => err instanceof Error ? err.message : String(err);
function parseId(val) {
	if (typeof val === "string" && val.trim()) return val.trim();
	throw new TypeError("定时任务的 id 不能为空");
}
const refId = (ref) => parseId(typeof ref === "string" ? ref : ref.id);
function parseCron(val, id) {
	const cron = typeof val === "string" ? val.trim() : "";
	if (!cron) throw new TypeError(`定时任务 "${id}" 的 cron 不能为空`);
	try {
		new Cron(cron, { paused: true }).stop();
	} catch (e) {
		throw new Error(`定时任务 "${id}" 的 cron 表达式无效：${cron}`, { cause: e });
	}
	return cron;
}
function pickExtra(input) {
	const extra = {};
	for (const [k, v] of Object.entries(input)) if (v !== void 0 && !RESERVED_KEYS.has(k)) extra[k] = v;
	return extra;
}
var JsonSchedulerImpl = class {
	filePath;
	options;
	records = /* @__PURE__ */ new Map();
	hydration;
	pending = Promise.resolve();
	saveError;
	disposed = false;
	constructor(filePath, options = {}) {
		this.filePath = resolve$1(filePath);
		this.options = options;
		this.hydration = this.load();
	}
	ready = () => this.hydration;
	use(input, handler) {
		if (typeof handler !== "function") throw new TypeError("use() 的第二个参数必须是函数");
		const id = parseId(input.id);
		const cron = parseCron(input.cron, id);
		const extra = pickExtra(input);
		let record = this.records.get(id);
		if (record) {
			if (record.cronSource === "use") record.cron = cron;
			record.handler = handler;
			Object.assign(record.extra, extra);
			record.updatedAt = nowIso();
		} else {
			const time = nowIso();
			record = {
				id,
				cron,
				status: "running",
				cronSource: "use",
				createdAt: time,
				updatedAt: time,
				lastRunAt: null,
				lastError: null,
				runCount: 0,
				extra,
				handler
			};
			this.records.set(id, record);
		}
		this.arm(record);
		this.queueSave();
		return () => this.remove(id);
	}
	update(patch) {
		const record = this.records.get(parseId(patch.id));
		if (!record) return false;
		if (patch.cron !== void 0) {
			record.cron = parseCron(patch.cron, record.id);
			record.cronSource = "update";
		}
		Object.assign(record.extra, pickExtra(patch));
		record.updatedAt = nowIso();
		if (patch.cron !== void 0) this.arm(record);
		this.queueSave();
		return true;
	}
	remove(ref) {
		const record = this.records.get(refId(ref));
		if (!record) return false;
		this.disarm(record);
		this.records.delete(record.id);
		this.queueSave();
		return true;
	}
	async trigger(ref) {
		const record = this.records.get(refId(ref));
		if (!record) throw new Error(`定时任务 "${refId(ref)}" 不存在`);
		if (!record.handler) throw new Error(`定时任务 "${record.id}" 还没有绑定回调`);
		await this.run(record, "manual");
	}
	stop(ref) {
		return this.setStatus(refId(ref), "paused");
	}
	start(ref) {
		return this.setStatus(refId(ref), "running");
	}
	stopAll() {
		this.setAllStatus("paused");
	}
	startAll() {
		this.setAllStatus("running");
	}
	jobs() {
		return [...this.records.values()].map((r) => ({
			...r.extra,
			id: r.id,
			cron: r.cron,
			status: r.status,
			hasHandler: Boolean(r.handler),
			nextRunAt: r.status === "running" ? r.job?.nextRun()?.toISOString() ?? null : null,
			lastRunAt: r.lastRunAt,
			lastError: r.lastError,
			runCount: r.runCount,
			createdAt: r.createdAt,
			updatedAt: r.updatedAt
		}));
	}
	async flush() {
		await this.pending;
		const err = this.saveError;
		if (err !== void 0) {
			this.saveError = void 0;
			throw err;
		}
	}
	async dispose() {
		this.disposed = true;
		for (const r of this.records.values()) this.disarm(r);
		await this.pending;
	}
	setStatus(id, status) {
		const record = this.records.get(id);
		if (!record || record.status === status) return Boolean(record);
		record.status = status;
		record.updatedAt = nowIso();
		status === "paused" ? this.disarm(record) : this.arm(record);
		this.queueSave();
		return true;
	}
	setAllStatus(status) {
		let changed = false;
		for (const record of this.records.values()) if (record.status !== status) {
			record.status = status;
			record.updatedAt = nowIso();
			status === "paused" ? this.disarm(record) : this.arm(record);
			changed = true;
		}
		if (changed) this.queueSave();
	}
	arm(record) {
		this.disarm(record);
		if (this.disposed || !record.handler || record.status === "paused") return;
		try {
			record.job = new Cron(record.cron, {
				protect: this.options.protect ?? true,
				unref: this.options.unref ?? false,
				timezone: this.options.timezone,
				catch: true
			}, () => this.run(record, "schedule"));
		} catch (e) {
			record.lastError = messageOf(e);
			this.report(e, {
				phase: "run",
				id: record.id
			});
		}
	}
	disarm(record) {
		record.job?.stop();
		record.job = void 0;
	}
	async run(record, reason) {
		const startedAt = /* @__PURE__ */ new Date();
		record.lastRunAt = startedAt.toISOString();
		try {
			await record.handler({
				id: record.id,
				cron: record.cron,
				reason,
				startedAt,
				job: this.jobs().find((j) => j.id === record.id)
			});
			record.lastError = null;
		} catch (e) {
			record.lastError = messageOf(e);
			if (reason === "manual") throw e;
			this.report(e, {
				phase: "run",
				id: record.id
			});
		} finally {
			record.runCount++;
		}
	}
	report(error, context) {
		if (this.options.onError) {
			try {
				this.options.onError(error, context);
			} catch {}
			return;
		}
		console.error(`[json-scheduler] ${context.phase} 失败${context.id ? `（${context.id}）` : ""}:`, error);
	}
	queueSave() {
		this.pending = this.pending.then(() => this.write()).then(() => {
			this.saveError = void 0;
		}).catch((e) => {
			this.saveError = e;
			this.report(e, { phase: "save" });
		});
	}
	async write() {
		const payload = {
			version: 1,
			updatedAt: nowIso(),
			jobs: [...this.records.values()].map((r) => ({
				...r.extra,
				id: r.id,
				cron: r.cron,
				status: r.status,
				cronSource: r.cronSource,
				createdAt: r.createdAt,
				updatedAt: r.updatedAt,
				lastRunAt: r.lastRunAt,
				lastError: r.lastError,
				runCount: r.runCount
			}))
		};
		await mkdir(dirname(this.filePath), { recursive: true });
		const tmp = `${this.filePath}.${process.pid}.tmp`;
		await writeFile(tmp, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
		await rename(tmp, this.filePath);
	}
	async load() {
		let raw;
		try {
			raw = await readFile(this.filePath, "utf8");
		} catch (e) {
			if (e?.code === "ENOENT") return;
			throw e;
		}
		if (!raw.trim()) return;
		const parsed = JSON.parse(raw);
		const list = Array.isArray(parsed) ? parsed : parsed?.jobs ?? [];
		for (const stored of list) {
			if (!stored || typeof stored !== "object") continue;
			const id = typeof stored.id === "string" ? stored.id.trim() : "";
			const cron = typeof stored.cron === "string" ? stored.cron.trim() : "";
			if (!id || !cron) continue;
			const status = stored.status === "paused" ? "paused" : "running";
			const cronSource = stored.cronSource === "update" ? "update" : "use";
			const extra = pickExtra(stored);
			let existing = this.records.get(id);
			if (!existing) {
				const time = typeof stored.createdAt === "string" ? stored.createdAt : nowIso();
				existing = {
					id,
					cron,
					status,
					cronSource,
					createdAt: time,
					updatedAt: typeof stored.updatedAt === "string" ? stored.updatedAt : time,
					lastRunAt: stored.lastRunAt ?? null,
					lastError: stored.lastError ?? null,
					runCount: stored.runCount ?? 0,
					extra
				};
				this.records.set(id, existing);
			} else {
				existing.status = status;
				existing.cronSource = cronSource;
				if (cronSource === "update") existing.cron = cron;
				Object.assign(existing.extra, {
					...extra,
					...existing.extra
				});
			}
		}
		for (const r of this.records.values()) if (r.handler) this.arm(r);
	}
};
const scheduler = new JsonSchedulerImpl(join(DSH_PLUGIN_HOME, "jobs.json"));
await scheduler.ready();
// src/service/runtime.ts
let starting = null;
let dispose = null;
/** 上一轮刷盘里每条失败回复的原因：只用来去重日志，行不再出现时清掉。 */
const chatFlushFailures = /* @__PURE__ */ new Map();
const runtime = defineService({ start() {
	if (dispose) return Promise.resolve(dispose);
	if (starting) return starting;
	starting = activate().finally(() => {
		starting = null;
	});
	return starting;
} });
async function closeFinishedSupervisors() {
	for (const supervisor of await db.supervisor.listActive()) {
		const tickets = await Promise.all((await db.supervisorTicket.listBySupervisor(supervisor.id)).map((link) => db.ticket.findById(link.ticketId)));
		if (!tickets.length || tickets.some((ticket) => !ticket || ![
			"done",
			"completed",
			"cancelled"
		].includes(ticket.status))) continue;
		if ((await db.inbox.listPending("supervisor", null)).some((message) => message.supervisorId === supervisor.id)) continue;
		await db.supervisor.close(supervisor.id, (/* @__PURE__ */ new Date()).toISOString());
		if (supervisor.sessionId) {
			await session.stop(supervisor.sessionId).catch(() => void 0);
			await archive.session(supervisor.sessionId);
		}
	}
}
async function activate() {
	const controller = new AbortController();
	const pending = /* @__PURE__ */ new Set();
	const unregister = [];
	const stops = [];
	let restoreShell;
	let closing = null;
	const close = () => {
		if (closing) return closing;
		closing = (async () => {
			controller.abort(/* @__PURE__ */ new Error("runtime_stopped"));
			for (const remove of unregister) remove();
			await Promise.allSettled(stops.map((stop) => stop()));
			await Promise.allSettled([...pending]);
			await restoreShell?.();
			dispose = null;
		})();
		return closing;
	};
	function track(action) {
		if (controller.signal.aborted) return Promise.resolve();
		const task = Promise.resolve().then(action).finally(() => pending.delete(task));
		pending.add(task);
		return task;
	}
	try {
		stops.push(() => devops.cleanup());
		stops.push(session.start(), worktree.start(), project.start(), inbox.start(), worker$1.start());
		await scheduler.ready();
		await session.workspace();
		if (await session.findOrchestrator()) await session.create("orchestrator", {});
		await project.sync();
		restoreShell = await shell.start();
		stops.push(await chat.start(controller.signal));
		await worker$1.recover();
		await triggerRouting.reconcileClosed();
		unregister.push(scheduler.use({
			id: "supermesh:runtime",
			cron: "* * * * * *"
		}, () => track(async () => {
			await worker$1.rescue();
			await worker$1.reconcileBackground();
			await inbox.deliverAnswers();
			await inbox.deliver();
			await worker$1.reconcile();
			await forge.reconcile();
			await closeFinishedSupervisors();
			const active = getServerContext(server).agents.list();
			const entries = [];
			for (const agent of active) {
				const identity = await session.resolve(agent.id);
				if (identity) entries.push({
					agent,
					identity
				});
			}
			await chatEnvironment.reconcile(entries);
		})));
		unregister.push(scheduler.use({
			id: "supermesh:projects",
			cron: "*/5 * * * * *"
		}, () => track(async () => {
			await project.sync();
			await shell.refresh();
		})));
		let collectedGithubAt = 0;
		let collectedGitlabAt = 0;
		unregister.push(scheduler.use({
			id: "supermesh:github",
			cron: "*/10 * * * * *"
		}, () => track(async () => {
			const configured = (await setting.load()).collectIntervalSeconds;
			if (!pollDue(collectedGithubAt, Math.max(configured, github.pollIntervalSeconds()))) return;
			const interval = pollInterval(configured, await github.pollInterval(controller.signal));
			if (!pollDue(collectedGithubAt, interval)) return;
			try {
				await project.sync();
				const failures = (await github.harvest?.(controller.signal) ?? []).filter((result) => !result.ok);
				if (failures.length) throw new Error(failures.map((result) => result.reason ?? "channel_operation_failed").join(", "));
			} finally {
				collectedGithubAt = Date.now();
			}
		})));
		unregister.push(scheduler.use({
			id: "supermesh:github:flush",
			cron: "*/10 * * * * *"
		}, () => track(async () => {
			const failures = (await github.flush(controller.signal)).filter((result) => !result.ok);
			if (failures.length) throw new Error(failures.map((result) => result.reason ?? "channel_operation_failed").join(", "));
		})));
		unregister.push(scheduler.use({
			id: "supermesh:gitlab",
			cron: "*/10 * * * * *"
		}, () => track(async () => {
			if (!pollDue(collectedGitlabAt, (await setting.load()).collectIntervalSeconds)) return;
			try {
				const failures = (await gitlab.harvest?.(controller.signal) ?? []).filter((result) => !result.ok);
				if (failures.length) throw new Error(failures.map((result) => result.reason ?? "channel_operation_failed").join(", "));
			} finally {
				collectedGitlabAt = Date.now();
			}
		})));
		unregister.push(scheduler.use({
			id: "supermesh:gitlab:flush",
			cron: "*/10 * * * * *"
		}, () => track(async () => {
			const failures = (await gitlab.flush(controller.signal)).filter((result) => !result.ok);
			if (failures.length) throw new Error(failures.map((result) => result.reason ?? "channel_operation_failed").join(", "));
		})));
		unregister.push(scheduler.use({
			id: "supermesh:chat:flush",
			cron: "*/5 * * * * *"
		}, () => track(async () => {
			await chat.tickPassiveAll();
			const flushed = await chat.flushAll(controller.signal);
			const seen = /* @__PURE__ */ new Set();
			for (const outcome of flushed) {
				const key = `${outcome.channelId}:${outcome.id}`;
				seen.add(key);
				if (outcome.ok) {
					chatFlushFailures.delete(key);
					continue;
				}
				const reason = outcome.reason ?? "channel_operation_failed";
				if (chatFlushFailures.get(key) === reason) continue;
				chatFlushFailures.set(key, reason);
				console.warn(`[supermesh:chat:flush] ${key} -> ${reason}`);
			}
			for (const key of chatFlushFailures.keys()) if (!seen.has(key)) chatFlushFailures.delete(key);
		})));
		dispose = close;
		return close;
	} catch (error) {
		await close();
		throw error;
	}
}
// src/index.ts
const inject = [
	"agents",
	"agentPresets",
	"sessionController",
	"workspaceRegistry",
	"sessionQuery",
	"sessionData",
	"sessions",
	"credentials",
	"connection",
	"connection.authentication",
	"webServer",
	"workingDirectory",
	"worktrees",
	"forgeSession",
	"shellEnv",
	"tools"
];
async function apply(ctx) {
	await ctx.effect(async function* () {
		for (const preset of presets) {
			yield await ctx.agentPresets.register(preset);
			yield session.register(preset.id);
		}
	}, "supermesh:presets");
	const existing = ctx.agents.list();
	ctx.on("agent/created", ({ agent, source }) => handleAgentCreated(ctx, agent, source));
	ctx.on("session/event", handleSessionEvent);
	ctx.inject(["dsBotPlugins", "llm"], registerDsBot);
	await ctx.effect(() => server(ctx, { admit: (event) => ctx.connection.admit({ headers: event.req.headers }) }), "supermesh:routes");
	await ctx.effect(() => skill.install(ctx), "supermesh:skills");
	for (const agent of existing) {
		const identity = await session.resolve(agent.id);
		if (identity && ctx.agents.get(agent.id) === agent) await attachAgentSkills(ctx, agent, identity.role);
	}
	await ctx.effect(() => runtime.start(), "supermesh:runtime");
	for (const agent of existing) {
		const identity = await session.resolve(agent.id);
		if (identity && ctx.agents.get(agent.id) === agent) await chatEnvironment.attach(agent, identity);
	}
}
export { apply, inject };
