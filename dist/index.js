import { $ as markThread, A as bot, At as Thread, B as worktree, Bt as ChannelError, C as normalizeAndValidateTicketApproval, Ct as resolveGroupPolicy, D as triggerRouting, Dt as Ticket, E as isBotChannelId, Et as db, F as memory, Ft as now, G as chat, H as references, I as channel, It as number, J as channelResource, K as auxiliary, L as session, Lt as record, M as project, Mt as DSH_PLUGIN_HOME, N as enqueueQuestion, Nt as isForbiddenRepoPath, O as authorization, Ot as summarizeTicketPullRequests, P as isMemorySection, Pt as digest, Q as looksLikeUncardedQuestion, R as inbox, Rt as text, S as hasTicketApprovalGrant, St as resolveEffectivePersona, T as resolveEffectiveTicketPolicy, Tt as listChatChannelIds, U as chatEnvironment, V as shell, W as internalRoleOf, X as filterTicketThreadsForRole, Y as filterContextThreadsForRole, Z as isThreadSubscribedForTrigger, _ as registerMissingThreads, _t as ticketMedia, a as notifyFeishuTicketCreated, at as questionParameters, b as consumeTicketApprovalGrant, bt as extractChatScopeAndId, c as result, ct as roleModel, d as hasGitCapability, dt as readChatArchive, et as relayChatAskToReception, f as isGitChannelId, ft as singlet, g as latestTriggerStrength, gt as deliverable, h as isChannelAdministrator, ht as ticketAuthorizationRequired, i as worker$1, it as shortKind, j as server, jt as isOpenAsk, k as authorizationDenialMessage, kt as TicketRepository, l as git, lt as setting, m as courier, mt as ticketAllowed, n as formatRoundContext, nt as replyKey, o as syncRunningFeishuProgressCards, ot as askScopeKeyOf, p as githubResource, pt as addressedToBot, q as assertRoleCanReadThread, r as extractBotScopeAndId, rt as requireObserved, s as notifyTicketReady, st as askWait, t as registerDsBot, tt as relayChatReplyToReception, u as getGitProvider, ut as processing, v as resolveChatTriggerAuthority, vt as defineService, w as registerTicketApproval, wt as isChatChannelId, x as findTicketApprovalGrant, xt as isGroupListened, y as triggerStrength, yt as CHAT_SCENARIO_PRESET_LABELS, z as repository, zt as timestamp } from "./room-DIxfBBmb.js";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, isAbsolute, join, resolve as resolve$1 } from "node:path";
import { fileURLToPath } from "node:url";
import process from "node:process";
import { encode } from "@toon-format/toon";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { boundContextSummary, createUserMessage } from "@deepseek-ai/dsh-llm";
import { getServerContext } from "dsh-h3/utils";
import { defineTool as defineTool$1 } from "@deepseek-ai/dsh-tools";
import { CordisError } from "@deepseek-ai/cordis";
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
const ROLE_SECTIONS = {
	reception: [
		"shared",
		"channels",
		"replies",
		"reception"
	],
	orchestrator: [
		"shared",
		"channels",
		"replies",
		"orchestrator",
		"query",
		"subscriptions"
	],
	manager: [
		"shared",
		"channels",
		"replies",
		"manager",
		"query",
		"subscriptions",
		"team/communication",
		"team/scope",
		"team/delivery",
		"cli"
	],
	worker: [
		"shared",
		"channels",
		"worker",
		"subscriptions",
		"team/communication",
		"team/scope",
		"team/delivery",
		"work",
		"cli"
	]
};
function composePrompt(role) {
	return ROLE_SECTIONS[role].map((name) => promptFile(name)).join("\n\n");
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
const progressUpdates = {
	id: "progress-updates",
	name: "@deepseek-ai/dsh-progress-updates"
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
	const address = thread.kind !== "chat" ? void 0 : isBotChannelId(thread.channelId) ? extractBotScopeAndId(thread.channelId, thread.refId) : isChatChannelId(thread.channelId) ? extractChatScopeAndId(thread.channelId, thread.refId) : void 0;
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
		const repoPrs = ticket.repositories ?? [];
		const primaryPr = repoPrs.find((repo) => repo.prUrl && repo.prState === "open") ?? repoPrs.find((repo) => repo.prUrl);
		const number = primaryPr?.prUrl?.match(/\/(\d+)\/?$/)?.[1];
		lines.push(line(ticket.id, ticket.status, ticket.deliveryMode ? `mode=${ticket.deliveryMode}` : void 0, `paused=${Boolean(ticket.paused)}`, `project=${ticket.projectId ?? "null"}`, ticket.title ? `title=${field(ticket.title)}` : void 0));
		if (primaryPr || ticket.deliveryMode !== "task") lines.push(line(`PR ${number ? `#${number}` : "null"}`, `prState=${primaryPr?.prState ?? "null"}`, `ciState=${primaryPr?.ciState ?? "null"}`));
		if (ticket.repositories?.length) for (const repo of ticket.repositories) lines.push(line(`repo=${repo.repositorySlug ?? repo.repositoryId}`, repo.status ? `status=${repo.status}` : void 0, repo.branch ? `branch=${repo.branch}` : void 0, repo.prUrl ? `pr=${repo.prUrl}` : void 0, repo.mergeError ? `mergeError=${excerpt(repo.mergeError, 80)}` : void 0));
		if (ticket.resultSummary) lines.push(`resultSummary: ${excerpt(ticket.resultSummary, 240)}`);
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
	["sessionId", "s"]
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
	"recoveryNote",
	"resultSummary"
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
			if (name === "refId" && type === "th" && typeof child === "string" && "channelId" in item && typeof item.channelId === "string" && (isChatChannelId(item.channelId) || isBotChannelId(item.channelId))) {
				const { scope, chatId } = isBotChannelId(item.channelId) ? extractBotScopeAndId(item.channelId, child) : extractChatScopeAndId(item.channelId, child);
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
// src/ai/_shared/tools/visual-schema.ts
const visualBlockParameterSpec = {
	type: "object",
	additionalProperties: false,
	description: "可选统一可视化块（用于 Web 成果页/行动中心及飞书/微信/QQ 卡片与长图/PDF 渲染）：支持核心结论、要点、指标对比、执行步骤计划、变更全景雷达、图片/前后对比图/Mermaid 流程图与产物链接。",
	properties: {
		headline: {
			type: "string",
			description: "一句话核心结论（展示在卡片与可视化面板顶部）。"
		},
		highlights: {
			type: "array",
			items: { type: "string" },
			description: "2-5 条用户可见的核心要点。"
		},
		metrics: {
			type: "array",
			description: "关键量化指标对比（如耗时、通过率、体积变化）。",
			items: {
				type: "object",
				additionalProperties: false,
				properties: {
					label: {
						type: "string",
						required: true
					},
					value: {
						type: "string",
						required: true
					},
					before: { type: "string" },
					delta: { type: "string" },
					tone: {
						type: "string",
						enum: [
							"good",
							"warn",
							"neutral"
						]
					}
				}
			}
		},
		steps: {
			type: "array",
			description: "方案计划或关键步骤清单（适用于方案确认、拆解说明与阶段进度）。",
			items: {
				type: "object",
				additionalProperties: false,
				properties: {
					title: {
						type: "string",
						required: true
					},
					detail: { type: "string" },
					status: {
						type: "string",
						enum: [
							"pending",
							"active",
							"done",
							"risk"
						]
					}
				}
			}
		},
		changeOverview: {
			type: "object",
			additionalProperties: false,
			description: "工程变更全景概览：变更维度雷达、核心改动模块与验证通过状态。",
			properties: {
				dimensions: {
					type: "array",
					description: "架构/依赖/数据层/接口/配置/UI/测试/兼容性影响雷达。",
					items: {
						type: "object",
						additionalProperties: false,
						properties: {
							key: {
								type: "string",
								enum: [
									"framework",
									"dependencies",
									"schema",
									"api",
									"config",
									"ui",
									"tests",
									"breaking"
								],
								required: true
							},
							label: {
								type: "string",
								required: true
							},
							status: {
								type: "string",
								enum: [
									"changed",
									"unchanged",
									"risk"
								],
								required: true
							},
							detail: {
								type: "string",
								required: true
							}
						}
					}
				},
				modules: {
					type: "array",
					description: "核心变动模块列表。",
					items: {
						type: "object",
						additionalProperties: false,
						properties: {
							area: {
								type: "string",
								required: true
							},
							action: {
								type: "string",
								enum: [
									"added",
									"modified",
									"refactored",
									"removed",
									"fixed"
								],
								required: true
							},
							summary: {
								type: "string",
								required: true
							}
						}
					}
				},
				verifications: {
					type: "array",
					description: "验证项与通过徽章。",
					items: {
						type: "object",
						additionalProperties: false,
						properties: {
							name: {
								type: "string",
								required: true
							},
							status: {
								type: "string",
								enum: [
									"passed",
									"failed",
									"skipped"
								],
								required: true
							},
							detail: { type: "string" }
						}
					}
				}
			}
		},
		visuals: {
			type: "array",
			description: "可视化视觉成果：image（单图截图/效果图）、compare（改动前/后双图对比）、mermaid（架构/流程图）。本地文件路径将自动持久化托管。",
			items: {
				type: "object",
				additionalProperties: false,
				properties: {
					kind: {
						type: "string",
						enum: [
							"image",
							"compare",
							"mermaid"
						],
						required: true
					},
					title: {
						type: "string",
						required: true
					},
					caption: { type: "string" },
					path: {
						type: "string",
						description: "kind=image 时本地图片路径（PNG/JPG/WebP/SVG）。"
					},
					beforePath: {
						type: "string",
						description: "kind=compare 时改动前图片路径。"
					},
					afterPath: {
						type: "string",
						description: "kind=compare 时改动后图片路径。"
					},
					beforeLabel: { type: "string" },
					afterLabel: { type: "string" },
					diagram: {
						type: "string",
						description: "kind=mermaid 时 Mermaid 图源码。"
					}
				}
			}
		},
		artifacts: {
			type: "array",
			description: "可供预览或下载的交付产物（如演示视频 .mp4/.webm/.mov、Markdown 报告、PDF、HTML 预览页或线上 URL）。",
			items: {
				type: "object",
				additionalProperties: false,
				properties: {
					title: {
						type: "string",
						required: true
					},
					kind: {
						type: "string",
						enum: [
							"pdf",
							"report",
							"html",
							"video",
							"file",
							"url"
						]
					},
					pathOrUrl: {
						type: "string",
						required: true
					}
				}
			}
		}
	}
};
// src/ai/_shared/tools/channel.ts
function isMessagingChannelId(value) {
	return isChatChannelId(value) || isBotChannelId(value);
}
function getMessagingChannel(channelId) {
	if (isBotChannelId(channelId)) return bot.getChannel(channelId);
	if (isChatChannelId(channelId)) return chat.getChannel(channelId);
}
function extractScopeAndId(channelId, refId) {
	return isBotChannelId(channelId) ? extractBotScopeAndId(channelId, refId) : extractChatScopeAndId(channelId, refId);
}
async function triggerRound(trigger) {
	const row = await db.sourceState.find(trigger.channelId, `trigger_meta:${trigger.id}`);
	if (!row) return;
	try {
		const parsed = JSON.parse(row.value);
		if (parsed && typeof parsed === "object" && !Array.isArray(parsed) && "round" in parsed) return parsed.round;
	} catch {}
}
async function readGroupTarget(refs, target, offset, limit, exec, detailed) {
	if (!isMessagingChannelId(target.channelId)) throw new Error("目标渠道不可用");
	const messagingChannel = getMessagingChannel(target.channelId);
	if (!messagingChannel) throw new Error(`聊天渠道 ${target.channelId} 不可用`);
	if (isBotChannelId(target.channelId)) {
		const address = bot.parseChatId(target.targetId);
		if (address?.scope === "group") {
			const threadId = `${target.channelId}:group:${target.targetId}`;
			const thread = await db.thread.findById(threadId);
			if (thread) {
				await markThread(exec, thread.id);
				const rendered = channelMessages(refs, await messagingChannel.readThread(thread.id, offset, limit, exec.signal), thread);
				if (detailed) return JSON.stringify(rendered);
				return renderChatTimeline(rendered.thread, rendered.items, rendered.next_offset, rendered.next_resource, rendered.trigger);
			}
			const live = bot.readGroupHistory(address.roomId, address.botId);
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
				channelId: target.channelId,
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
	const thread = (await db.thread.listByChannel(target.channelId)).filter((thread) => thread.kind === "chat" && extractScopeAndId(target.channelId, thread.refId).scope === "group" && extractScopeAndId(target.channelId, thread.refId).chatId === target.targetId).sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))[0];
	if (thread) {
		await markThread(exec, thread.id);
		const rendered = channelMessages(refs, await messagingChannel.readThread(thread.id, offset, limit, exec.signal), thread);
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
function matchDiscussionPattern(item, pattern) {
	const trimmed = pattern.trim();
	if (!trimmed) return true;
	const haystack = `${item.actor ?? ""}\n${item.body ?? ""}`;
	try {
		return new RegExp(trimmed, "i").test(haystack);
	} catch {
		return haystack.toLowerCase().includes(trimmed.toLowerCase());
	}
}
async function readGitDiscussion(adapter, normalized, options, signal) {
	if (!options.latest && !options.pattern?.trim()) return adapter.read(normalized, options.offset, options.limit, signal);
	const collected = [];
	let cursor = 0;
	const maxItems = 500;
	while (cursor !== null && collected.length < maxItems) {
		const page = await adapter.read(normalized, cursor, Math.min(100, maxItems - collected.length), signal);
		collected.push(...page.items);
		cursor = page.next_offset;
	}
	const filtered = options.pattern?.trim() ? collected.filter((item) => matchDiscussionPattern(item, options.pattern)) : collected;
	if (options.latest) {
		const end = Math.max(0, filtered.length - options.offset);
		const start = Math.max(0, end - options.limit);
		const items = filtered.slice(start, end);
		return {
			items,
			next_offset: start > 0 ? options.offset + items.length : null,
			next_resource: null
		};
	}
	const items = filtered.slice(options.offset, options.offset + options.limit);
	return {
		items,
		next_offset: options.offset + items.length < filtered.length ? options.offset + items.length : null,
		next_resource: null
	};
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
	if (thread.kind !== "chat" || !isMessagingChannelId(channel)) return;
	const isBot = isBotChannelId(channel);
	const { scope, chatId } = extractScopeAndId(channel, thread.refId);
	const config = isBot ? await bot.loadConfig(channel) : await chat.loadConfig(channel);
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
	if (!isBot || scope !== "group") return context;
	const facts = isGroupListened(config, chatId) && thread.id === `${channel}:group:${chatId}` ? await bot.roomContext(chatId, resolveGroupPolicy(config, chatId).defaultProjectId) : void 0;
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
		const handleRole = internalRoleOf(handle);
		if (handleRole) throw internalRoleTargetError(handleRole, identity.role);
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
		const links = identity.role === "worker" && identity.ticketId ? await db.ticketThread.listSubscriptionsByTicket(identity.ticketId) : [];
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
			if (thread.kind === "chat" && isMessagingChannelId(thread.channelId)) {
				const messagingChannel = getMessagingChannel(thread.channelId);
				if (!messagingChannel) throw new Error(`聊天渠道 ${thread.channelId} 不可用`);
				const mode = targetView === "messages" ? "thread" : targetView;
				const rendered = channelMessages(refs, await messagingChannel.readTrigger(trigger.id, mode, offset, limit, exec.signal, chatReadOptions), thread, trigger, { round: await triggerRound(trigger) });
				if (detailed) return JSON.stringify(rendered);
				return renderChatTimeline(rendered.thread, rendered.items, rendered.next_offset, rendered.next_resource, rendered.trigger);
			}
			if (isGitChannelId(thread.channelId) && thread.url) {
				if (targetView !== "messages") throw new Error(`view=${targetView} 仅适用于聊天渠道触发`);
				const adapter = git.getChannel(thread.channelId);
				const result = await readGitDiscussion(adapter, await adapter.normalize(thread.url), {
					offset,
					limit,
					latest: args.latest,
					pattern: args.pattern
				}, exec.signal);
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
			if (thread.kind === "chat" && isMessagingChannelId(thread.channelId)) {
				const messagingChannel = getMessagingChannel(thread.channelId);
				if (!messagingChannel) throw new Error(`聊天渠道 ${thread.channelId} 不可用`);
				const rendered = channelMessages(refs, await messagingChannel.readThread(thread.id, offset, limit, exec.signal, chatReadOptions), thread);
				if (detailed) return JSON.stringify(rendered);
				return renderChatTimeline(rendered.thread, rendered.items, rendered.next_offset, rendered.next_resource, rendered.trigger);
			}
			if (isGitChannelId(thread.channelId) && thread.url) {
				const adapter = git.getChannel(thread.channelId);
				const result = await readGitDiscussion(adapter, await adapter.normalize(thread.url), {
					offset,
					limit,
					latest: args.latest,
					pattern: args.pattern
				}, exec.signal);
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
			const [subscriptionLinks, contextLinks, ticketRepos] = await Promise.all([
				db.ticketThread.listSubscriptionsByTicket(ticket.id),
				db.ticketThread.listContextByTicket(ticket.id),
				db.ticketRepository.listWithRepositoryByTicket(ticket.id)
			]);
			const [accessibleLinks, accessibleContexts] = await Promise.all([filterTicketThreadsForRole(identity.role, identity.ticketId, ticket.id, subscriptionLinks, allowedThreads), filterContextThreadsForRole(identity.role, contextLinks, allowedThreads)]);
			for (const link of accessibleLinks) await markThread(exec, link.threadId);
			for (const link of accessibleContexts) await markThread(exec, link.threadId);
			const items = [
				{
					...ticket,
					repositories: ticketRepos
				},
				...accessibleLinks.map((link) => ({
					relation: "source",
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
		const resolvedGit = await git.resolveForResource(resource);
		if (!resolvedGit) throw new Error("不支持的渠道资源（支持 thread/<id>、trigger/<id>、ticket/<id> 以及 GitHub/GitLab 地址）");
		if (view !== void 0 && view !== "messages") throw new Error("读取外部 GitHub/GitLab 地址时 view 仅支持 messages 或省略");
		assertNoChatOnlyOptions(args, "GitHub/GitLab 资源");
		const target = await resolvedGit.channel.normalize(resource);
		try {
			const matched = await db.thread.findByRef(resolvedGit.provider.id, resolvedGit.provider.threadRefId(resolvedGit.resource));
			if (matched) await markThread(exec, matched.id);
		} catch {}
		const result = await resolvedGit.channel.read(target, offset, limit, exec.signal);
		if (detailed) return JSON.stringify(result);
		return renderDiscussion(shortenChannelItems(refs, result.items), result.next_offset, result.next_resource);
	}
});
function internalRoleTargetError(role, callerRole) {
	const guidance = role === "orchestrator" ? callerRole === "reception" ? "前台转交主编排请调用 delegate_to_orchestrator（写入同主代理主编排的内部收件箱）" : callerRole === "manager" ? "项目编排向主编排请示或上送请调用 ask / escalate（写入内部收件箱）" : "主编排是内部后台角色，内部协作使用 inbox / ask，向人提问用 ask_user" : `内部角色 ${role} 不是聊天成员`;
	return /* @__PURE__ */ new Error(`仅支持把 target 用于外部聊天目标：内部角色 ${role} 不是聊天渠道 target，不能读取或通过 send_channel / notice 发送；${guidance}。主编排不是 Chief/admin/main 或任何聊天机器人。`);
}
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
		const ticketRepos = await db.ticketRepository.listByTicket(ticket.id);
		if (["ready", "done"].includes(ticket.status) || ticketRepos.some((repo) => repo.prState === "merged")) return ticket;
		const latest = (await db.worker.listByTicket(ticket.id)).toSorted((left, right) => left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id)).at(-1);
		if (latest && (latest.reportState === "ready" || latest.reportState === "dropped")) return ticket;
	}
	const summary = tickets.map((ticket) => `${ticket.id}(${ticket.status})`).join("、");
	throw new Error(`result 只能在工单就绪或结束后发送：当前工单未就绪（${summary}）`);
}
function isDirectBotDelegation(thread) {
	return thread.kind === "chat" && isBotChannelId(thread.channelId) && bot.isDirectBotDelegation(thread);
}
async function triggerMentionedOthers(trigger, thread) {
	if (!trigger.human || trigger.kind !== "comment" || !trigger.text || !isGitChannelId(thread.channelId)) return false;
	const provider = getGitProvider(thread.channelId);
	if (!provider) return false;
	const bots = (await db.channelAccount.findByChannel(thread.channelId)).filter((account) => account.role === "bot");
	return provider.mentionedOthers(trigger.text, bots);
}
async function noticeReply(args, identity, exec, refs) {
	const targetHandle = args.target?.trim();
	if (!targetHandle) throw new Error("notice 必须提供环境注入的 target 句柄");
	if (!args.text?.trim()) throw new Error("notice 必须提供 text");
	const handleRole = internalRoleOf(targetHandle);
	if (handleRole) throw internalRoleTargetError(handleRole, identity.role);
	if (!targetHandle.startsWith("tgt_")) throw new Error("target 仅支持环境注入的稳定聊天 target 句柄（tgt_group_… / tgt_bot_…），不接受显示名、角色名或 Chief/admin/main 等名称；主编排等内部角色不是聊天目标，转交主编排请用 delegate_to_orchestrator 或内部 ask / escalate。");
	const resolved = await chatEnvironment.readTarget(identity, targetHandle);
	if (resolved.status === "gone") {
		if (exec.agent) await chatEnvironment.targetGone(exec.agent, identity);
		throw new Error("target_gone: 目标已删除或已移出群");
	}
	if (resolved.status === "denied") throw new Error("scope_denied: 当前角色无权向该目标发送");
	if (resolved.status !== "ok") throw new Error("target_gone: 目标已删除或已移出群");
	const target = resolved.target;
	if (!isMessagingChannelId(target.channelId)) throw new Error("notice 只能发往聊天渠道目标");
	if (target.targetType === "bot" && args.chat !== true) throw new Error("发送给聊天机器人 target 的 notice 仅支持 chat=true，且仅限用户明确要求与该机器人成员聊天；内部反馈、通知、请示不得发给 Chief 等聊天机器人。前台转交主编排请调用 delegate_to_orchestrator，项目编排用 ask / escalate 走内部收件箱。");
	if (looksLikeUncardedQuestion(args.text)) throw new Error("检测到正文包含需要用户回答或确认的问题：聊天渠道提问必须使用 ask_user 交互卡片（options/allowCustom），send_channel 只发结论或通知，不能夹带问题。");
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
		workerId: null,
		triggerId: null,
		threadId: null,
		ticketId: null,
		message: args.text
	});
	if (args.visual && typeof args.visual === "object") await deliverable.saveVisualPackage(row.id, args.visual, {
		title: args.text?.slice(0, 60),
		summary: args.text
	}).catch(() => void 0);
	if (row.status === "pending") getMessagingChannel(target.channelId)?.publish(row.id).catch(() => void 0);
	return replyResponse(refs, row, "notice");
}
const send_channel = defineTool({
	name: "send_channel",
	description: "统一对外发送入口：ack 确认收到，answer 回答已有问题或回复 Bot 委托，result 交付最终结果或回复 Bot 委托，notice 用环境 target 句柄单向通知外部聊天目标（群，或用户明确要求聊天时的聊天机器人成员）。ack/answer/result 用 triggerId，notice 不建立 ask。仅用于对外聊天；内部角色（orchestrator/reception/manager/worker）不是聊天 target：前台向主编排反馈、旁听提案、通知与请示用 delegate_to_orchestrator，项目编排用 ask/escalate，主编排用内部 inbox/ask_user，不得用 notice 发给 Chief 等聊天机器人。前台接待对聊天渠道直接发声；主编排与项目编排在 Git 渠道直接发言，聊天渠道自动中继前台接待统一转述。queued 不等于已送达。",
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
			description: "ack 确认收到一条触发，不占 result 位；answer 回答已有问题（含回复 DS Bot Bot 委托）；result 交付已就绪或已结束工单的最终结果（Bot 直接委托可直接最终回复）；notice 用 target 单向通知外部聊天目标，不建立 ask；发往聊天机器人成员 target 仅限用户明确要求聊天并传 chat: true，不得转交内部事项。"
		},
		triggerId: {
			type: "string",
			description: "目标触发的 tr:… 或完整 ID；ack、answer、result 必填。"
		},
		target: {
			type: "string",
			description: "notice 必填：环境注入的稳定外部聊天 target 句柄（群或聊天机器人成员）；不接受显示名、角色名或 Chief/admin/main 等名称；主编排等内部角色不是聊天 target。"
		},
		chat: {
			type: "boolean",
			description: "仅当用户明确要求与某位聊天机器人成员聊天时传 true；发往 bot target 的 notice 必填。主编排等内部角色不是聊天机器人，不得用本项或 notice 转交内部反馈、通知、请示。"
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
		},
		visual: visualBlockParameterSpec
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
		if (thread.kind === "chat" && isMessagingChannelId(thread.channelId) && looksLikeUncardedQuestion(args.text)) throw new Error("检测到正文包含需要用户回答或确认的问题：聊天渠道提问必须使用 ask_user 交互卡片（options/allowCustom），send_channel 只发结论或通知，不能夹带问题。请把结论与问题拆开，问题改用 ask_user（项目编排经 escalate/ask 上送）。");
		if (identity.role === "manager" && thread.projectId !== identity.projectId) {
			const tickets = await Promise.all((await db.ticketThread.listByThread(thread.id)).filter((link) => link.relation !== "context").map((link) => db.ticket.findById(link.ticketId)));
			if (!(identity.projectId ? await db.inbox.isRoutedToManager(identity.projectId, trigger.id) : false) && !tickets.some((ticket) => ticket?.projectId === identity.projectId)) throw new Error("触发不属于当前项目");
		}
		const resultTicket = purpose === "result" && !isDirectBotDelegation(thread) ? await assertResultReady(trigger.id, thread.id, identity) : void 0;
		const subscribed = await isThreadSubscribedForTrigger(thread.id, trigger.at);
		if (!addressedToBot({
			mentioned: Boolean(trigger.mentioned),
			subscribed,
			mentionedOthers: await triggerMentionedOthers(trigger, thread)
		})) {
			if (thread.kind === "chat") throw new Error("这条群聊消息没有 @ bot，也没有对应建单订阅，不能直接对外发言：若需人工确认建单请调用 ask_user（附 triggerId 与 approval），无需跟进则保持静默并结束邮件");
			throw new Error("这条消息没有 @ bot，也不是已订阅话题上的跟进：只做分诊记录，不对外发言");
		}
		if (resultTicket && thread.kind === "chat" && isChatChannelId(thread.channelId) && !isDirectBotDelegation(thread)) {
			await deliverable.ensureForTicket(resultTicket.id).catch(() => void 0);
			const sent = await notifyTicketReady(resultTicket.id, {
				forceNew: true,
				triggerId: trigger.id
			});
			if (identity.role === "manager" && identity.projectId) await triggerRouting.claimForReply(identity.projectId, trigger.id);
			if (sent) return line(`sent_result_card ${resultTicket.id}`, refs.short("i", sent.inboxId), "purpose=result", `role=${identity.role}`);
		}
		const mentionUserIds = Array.isArray(args.mentionUserIds) ? args.mentionUserIds.map((id) => id.trim()).filter(Boolean) : [];
		const cardMode = args.cardMode === "auto" || args.cardMode === "text" || args.cardMode === "card" ? args.cardMode : void 0;
		const targetMainAgentId = identity.mainAgentId ?? thread.mainAgentId ?? void 0;
		if (thread.kind === "chat" && (identity.role === "orchestrator" || identity.role === "manager") && !isDirectBotDelegation(thread) && await session.findReception(targetMainAgentId)) {
			const { row, mainAgentId } = await relayChatReplyToReception({
				origin: identity.role,
				mainAgentId: identity.mainAgentId ?? thread.mainAgentId ?? null,
				projectId: identity.projectId ?? thread.projectId,
				triggerId: trigger.id,
				threadId: thread.id,
				text: args.text,
				mentionUserIds,
				cardMode
			});
			if (args.visual && typeof args.visual === "object") await deliverable.saveVisualPackage(row.id, args.visual, {
				title: args.text?.slice(0, 60),
				summary: args.text
			}).catch(() => void 0);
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
			workerId: null,
			triggerId: trigger.id,
			threadId: thread.id,
			ticketId: null,
			message: args.text
		});
		if (identity.role === "manager" && identity.projectId) await triggerRouting.claimForReply(identity.projectId, trigger.id);
		if (row.status === "pending" && thread.kind === "chat" && isMessagingChannelId(thread.channelId)) {
			if (args.visual && typeof args.visual === "object") await deliverable.saveVisualPackage(row.id, args.visual, {
				title: args.text?.slice(0, 60),
				summary: args.text
			}).catch(() => void 0);
			if (mentionUserIds.length > 0 || cardMode) await courier.record(thread.channelId, "reply_meta", row.id, {
				...mentionUserIds.length > 0 ? { mentionUserIds } : {},
				...cardMode ? { cardMode } : {}
			});
			getMessagingChannel(thread.channelId)?.publish(row.id).catch(() => void 0);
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
		const [ticket, links] = await Promise.all([db.ticket.findById(ticketId), db.ticketThread.listContextByTicket(ticketId)]);
		if (!ticket) return void 0;
		return {
			ticket,
			contexts: (await Promise.all(links.map(async (link) => {
				const thread = await db.thread.findById(link.threadId);
				return thread ? {
					ticketId: link.ticketId,
					threadId: link.threadId,
					createdAt: link.createdAt,
					thread
				} : void 0;
			}))).filter((item) => item !== void 0)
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
		const existing = await db.ticketThread.findRelation(ticketId, threadId);
		if (existing) return {
			target: "ticket",
			ticketId,
			threadId,
			relation: existing,
			linked: false,
			existing: true
		};
		if (!await db.ticketThread.link(ticketId, threadId, (/* @__PURE__ */ new Date()).toISOString(), "context")) return {
			target: "ticket",
			ticketId,
			threadId,
			relation: await db.ticketThread.findRelation(ticketId, threadId) ?? "context",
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
		if (await db.ticketThread.findRelation(ticketId, threadId) !== "context") return {
			target: "ticket",
			ticketId,
			threadId,
			unlinked: false,
			existing: false
		};
		await db.ticketThread.unlink(ticketId, threadId);
		return {
			target: "ticket",
			ticketId,
			threadId,
			unlinked: true,
			existing: false
		};
	}
});
// src/ai/_shared/tools/context.ts
const link_context_thread = defineTool({
	name: "link_context_thread",
	description: "给触发或工单附加已存在的其他话题作为仅上下文参考（统一写入 TicketThread relation=context 或 TriggerThread）；不替代来源订阅或票间关联。",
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
const unlink_context_thread = defineTool({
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
	const header = line(message.id, `kind=${message.kind}`, `status=${message.status ?? "null"}`, `ticketId=${message.ticketId ?? "null"}`, message.actionKind ? `actionKind=${message.actionKind}` : void 0, message.title ? `title=${field(message.title)}` : void 0);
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
		...project.repositories?.length ? { repositories: project.repositories.map((repo) => `${repo.slug}(${repo.sourceKind ?? (repo.remoteUrl ? "clone" : "local")}${repo.directory ? `:${repo.directory}` : ""}${repo.remoteUrl ? `,${repo.remoteUrl}` : ""})`).join("; ") } : {
			repository: project.repository ?? null,
			directory: project.directory ?? null,
			remoteUrl: project.remoteUrl ?? null
		}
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
		lines.push(`原文：inbox_read {"ids":[${ids.map((id) => JSON.stringify(id)).join(",")}]}${truncated.length > ids.length ? " …" : ""}`);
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
	description: "只读摘要当前角色未处理邮件，不标已读、不完成邮件。",
	parameters: {},
	output: {
		schema: {
			type: "string",
			description: "未处理邮件摘要。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const id = exec.agent?.session.id ?? "";
		const refs = await mailRefs(id);
		const mailbox = await inbox.peek(id);
		if (!mailbox) throw new Error("unknown_session");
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
const inbox_read = defineTool({
	name: "inbox_read",
	description: "读取当前角色未处理邮件和投递失败的回复。默认按项目/话题分组返回精简摘要，传 ids 返回所选邮件完整正文，response_format=detailed 返回完整 JSON。渠道邮件带 trigger（聊天权限 senderRole、permission、canReadRepo、canPropose、canDispatch）及 thread（channelId、triage、project、repositories）。原文足够时可直接接话；需要渠道资料、群项目或历史消息时用 read_channel。strength=inferred 只是候选，strength=self 是你自己开的 issue。读取标为已读，处理完用 inbox_kill，ask 按当前角色协议作答。",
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
const report$1 = defineTool({
	name: "report",
	description: "向主编排报阶段结果：状态 + 清晰摘要。发完继续，不等答复；过程进度由 DSH Timeline 呈现，不再上报 progress。",
	parameters: {
		state: {
			type: "string",
			enum: [
				"ready",
				"failed",
				"dropped"
			],
			required: true,
			description: "ready 已就绪待验收 / failed 失败卡住 / dropped 无需继续。"
		},
		summary: {
			type: "string",
			required: true,
			description: "简明准确的阶段结论摘要。"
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
		let ticketMainAgentId = null;
		if (args.ticketId) {
			const ticket = await db.ticket.findById(args.ticketId);
			if (!ticket || ticket.projectId !== identity.projectId) throw new Error("工单不属于当前项目");
			ticketMainAgentId = ticket.mainAgentId;
		}
		const project = await db.project.findById(identity.projectId);
		await db.inbox.enqueue({
			type: "orchestrator",
			projectId: identity.projectId,
			mainAgentId: ticketMainAgentId ?? project?.defaultMainAgentId ?? null,
			origin: "manager",
			kind: "ticket",
			ticketId: args.ticketId ?? null,
			title: args.state,
			message: args.summary
		});
		return `recorded${args.ticketId ? ` ${args.ticketId}` : ""} · ${args.state}`;
	}
});
const ask$1 = defineTool({
	name: "ask",
	description: "向主编排提问。运行中默认原地异步阻塞等待答复（有新消息到达时自动让出并可传 waitAskId 续等）；传 wait=false 仅排队立即返回。",
	parameters: {
		question: {
			type: "string",
			description: "要主编排回答或转问人类的问题，一句话说清。首次提问必填；传 waitAskId 恢复等待时可省略。"
		},
		ticketId: {
			type: "string",
			description: "只做溯源，写进 Inbox.ticketId，不参与路由。"
		},
		waitAskId: {
			type: "string",
			description: "恢复等待此前被中断的待答 ask（传原 ask 短 ID 或完整 ID）。"
		},
		wait: {
			type: "boolean",
			description: "是否阻塞等待答复；运行中默认 true，传 false 仅排队后立即返回。"
		},
		dismiss: {
			type: "boolean",
			description: "配合 waitAskId 使用：true 时主动撤回/取消本项目发起的该条待答 ask（含级联取消中继子 ask）。"
		},
		visual: visualBlockParameterSpec
	},
	output: {
		schema: {
			type: "string",
			description: "单行回执：答复内容、关闭原因、打断提示或已排队 ask 的短 id 与去向。"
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
		let askId;
		const resumeId = args.waitAskId?.trim();
		if (resumeId) {
			const resolvedId = refs.resolve("i", resumeId);
			const existing = await db.inbox.findById(resolvedId);
			if (!existing || existing.kind !== "ask" || existing.origin !== "manager" || existing.projectId !== identity.projectId) throw new Error("找不到属于当前项目的待答 ask");
			if (args.dismiss) {
				const reason = args.question?.trim() || "项目编排已主动撤回该提问";
				if (!await inbox.dismissAskByScope(existing.id, {
					type: "manager",
					projectId: identity.projectId
				}, reason, (/* @__PURE__ */ new Date()).toISOString())) return `dismissed ${refs.short("i", existing.id)} · already_closed`;
				return `dismissed ${refs.short("i", existing.id)} · cancelled`;
			}
			askId = existing.id;
		} else {
			const question = args.question?.trim();
			if (!question) throw new Error("提问必须提供 question，或传 waitAskId 恢复等待");
			const ticket = args.ticketId ? await db.ticket.requireOpen(args.ticketId, identity.projectId) : void 0;
			const project = await db.project.findById(identity.projectId);
			const row = await db.inbox.enqueueAsk({
				type: "orchestrator",
				projectId: identity.projectId,
				mainAgentId: ticket?.mainAgentId ?? project?.defaultMainAgentId ?? null,
				origin: "manager",
				kind: "ask",
				ticketId: args.ticketId ?? null,
				message: question
			});
			if (args.visual && typeof args.visual === "object") await deliverable.saveVisualPackage(row.id, args.visual, {
				workspaceDir: ticket?.workspaceDir,
				title: ticket?.title ?? project?.name,
				projectName: project?.name,
				summary: question
			}).catch(() => void 0);
			inbox.deliver().catch(() => void 0);
			askId = row.id;
		}
		if (!(args.wait === true || args.wait !== false && (Boolean(resumeId) || Boolean(exec.toolStep)))) return `queued ask ${refs.short("i", askId)} → orchestrator`;
		const outcome = await askWait.wait({
			askId,
			sessionId: exec.agent?.session.id ?? "",
			scopeKey: askScopeKeyOf({
				role: "manager",
				projectId: identity.projectId
			}),
			signal: exec.signal
		});
		if (outcome.status === "answered") return `answered ${refs.short("i", askId)} · ${outcome.answer}`;
		if (outcome.status === "dismissed") return `dismissed ${refs.short("i", askId)} · ${outcome.reason}`;
		return `interrupted ${refs.short("i", askId)} · reason=${outcome.reason}${outcome.detail ? ` (${outcome.detail})` : ""} · 原提问保持待答，处理完新消息后可传 waitAskId="${refs.short("i", askId)}" 继续等待`;
	}
});
const escalate = defineTool({
	name: "escalate",
	description: "把一条已有的 Worker ask 原样上交主编排：问题文本不改，就地改 type 换处理者。",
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
		return `escalated ${refs.short("i", row.id)} → orchestrator`;
	}
});
// src/ai/manager/tools/repository.ts
const list_repositories = defineTool({
	name: "list_repositories",
	description: "列出当前项目绑定的全部目录与仓库（含本地路径、slug、远端地址、默认分支、来源类型、启停状态与是否为 Git 仓库 gitAvailable），供多仓核对与 dispatch_worker 选择参与仓库。",
	parameters: {
		enabledOnly: {
			type: "boolean",
			description: "true 时仅返回已启用的仓库；默认返回本项目全部仓库。"
		},
		response_format: responseFormat
	},
	output: {
		schema: {
			type: "string",
			description: "当前项目绑定的仓库清单；detailed 返回完整 JSON。"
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
		const repos = args.enabledOnly ? await db.repository.listEnabledByProject(identity.projectId) : await db.repository.listByProject(identity.projectId);
		const rows = await Promise.all(repos.map(async (repo) => ({
			id: repo.id,
			name: repo.name,
			slug: repo.slug,
			directory: repo.directory,
			remoteUrl: repo.remoteUrl,
			defaultBranch: repo.defaultBranch,
			sourceKind: repo.sourceKind,
			enabled: Boolean(repo.enabled),
			gitAvailable: await repository.gitAvailable(repo.id)
		})));
		const refs = await references.load(identity);
		if (wantsDetailed(args.response_format)) return shortJson(refs, {
			projectId: identity.projectId,
			repositories: rows
		});
		return toon({ repositories: rows });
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
	const lines = [line(`dispatched ${result.id}`, `project=${projectId}`, result.repositories?.length ? `repos=[${result.repositories.join(",")}]` : void 0, result.dependsOn?.length ? `dependsOn=[${result.dependsOn.join(",")}]` : void 0, result.dispatched ? `mail=${result.dispatched}` : void 0), `issueRefs=${list(result.issueRefs)} · added=${list(result.added)} · removed=${list(result.removed)} · unchanged=${list(result.unchanged)} · errors=${result.errors?.length ?? 0}`];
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
	const reposOf = (row) => {
		const entries = row.repositories;
		if (!Array.isArray(entries) || !entries.length) return null;
		return entries.map((entry) => {
			const item = entry;
			const slug = item.repositorySlug ?? item.slug ?? "repo";
			return item.status ? `${slug}:${item.status}` : slug;
		}).join(",");
	};
	const hasFollowups = view.some((row) => Array.isArray(row.followups) && row.followups.length > 0);
	const hasRepos = view.some((row) => Array.isArray(row.repositories) && row.repositories.length > 0);
	const hasSummary = view.some((row) => typeof row.resultSummary === "string" && row.resultSummary.trim().length > 0);
	const lines = [toon({ tickets: view.map((row) => {
		const repoList = Array.isArray(row.repositories) ? row.repositories : [];
		const prSummary = summarizeTicketPullRequests(repoList);
		return {
			id: row.id,
			projectId: row.projectId ?? null,
			title: row.title ?? null,
			status: row.status ?? null,
			deliveryMode: row.deliveryMode ?? "code",
			...hasRepos ? { repositories: reposOf(row) } : {},
			prState: prSummary.prState,
			ciState: prSummary.ciState,
			paused: Boolean(row.paused),
			attention: Boolean(row.attention),
			...hasSummary ? { resultSummary: typeof row.resultSummary === "string" && row.resultSummary.trim() ? excerpt(row.resultSummary, 100) : null } : {},
			...hasFollowups ? { followups: followupsOf(row) } : {}
		};
	}) })];
	for (const row of view) if (row.prepareError) lines.push(`blocked ${row.id}: prepareError=${row.prepareError}`);
	return lines.join("\n");
}
// src/service/ticket-stop.ts
const closed = (ticket) => ticket.status === "done" || ticket.status === "cancelled";
async function verifiedAdministrator(trigger) {
	if (isChatChannelId(trigger.channelId) || isBotChannelId(trigger.channelId)) return (await resolveChatTriggerAuthority(trigger))?.canDispatch === true;
	return isChannelAdministrator(trigger.channelId, trigger.actorName);
}
const ticketStop = defineService({ async stop(input) {
	const ticket = await db.ticket.findById(input.ticketId);
	if (!ticket || ticket.projectId !== input.projectId) throw new Error("工单不存在或不属于当前项目");
	if (closed(ticket)) throw new Error("工单已结束");
	const trigger = await db.trigger.findById(input.triggerId);
	if (!trigger) throw new Error("触发不存在");
	if (!trigger.human) throw new Error("停止工单必须绑定人发出的触发");
	if (!(await db.ticketThread.listByTicket(ticket.id)).some((row) => row.threadId === trigger.threadId && row.relation !== "context") && !await verifiedAdministrator(trigger)) throw new Error("停止工单必须绑定本票来源或跟进话题的人类触发，或已验证管理员发出的触发");
	const reason = input.reason?.trim() || "人类要求停止";
	await result.dismiss(ticket.id, reason);
	const endedAt = (await db.ticket.findById(ticket.id))?.endedAt ?? (/* @__PURE__ */ new Date()).toISOString();
	await db.triggerDisposition.append({
		triggerId: trigger.id,
		stage: "stop",
		outcome: "cancelled",
		reason: `${reason} · 操作者=${trigger.actorName ?? "未知"} · 来源=${trigger.channelId} · 话题=${trigger.threadId}`,
		at: endedAt,
		ticketId: ticket.id
	});
	return {
		ticketId: ticket.id,
		endedAt,
		reason
	};
} });
// src/ai/manager/tools/ticket.ts
const list_ticket$1 = defineTool({
	name: "list_ticket",
	description: "列本项目的任务（含参与仓库与交付摘要；detailed 返回 JSON 字符串，在 run_code 中请用 JSON.parse 解析）。判重时必看。",
	parameters: {
		status: {
			type: "string",
			enum: [
				"queued",
				"running",
				"ready",
				"done",
				"cancelled"
			],
			description: "只看某个状态；省略表示不含已终态（done / cancelled）的票。"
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
		const ticketRepos = await db.ticketRepository.listWithRepositoryByTickets(tickets.map((ticket) => ticket.id));
		const reposByTicket = /* @__PURE__ */ new Map();
		for (const item of ticketRepos) {
			const list = reposByTicket.get(item.ticketId);
			if (list) list.push(item);
			else reposByTicket.set(item.ticketId, [item]);
		}
		const rows = await Promise.all(tickets.map(async (ticket) => ({
			...ticket,
			repositories: reposByTicket.get(ticket.id) ?? [],
			followups: await triggerRouting.ticketFollowupsCompact(ticket.id)
		})));
		if (wantsDetailed(args.response_format)) return shortJson(refs, rows);
		return formatTicketList(refs, rows);
	}
});
const link_ticket = defineTool({
	name: "link_ticket",
	description: "建一张本项目工单到另一张工单的关联（支持同项目或跨项目依赖/关联）。",
	parameters: {
		ticketId: {
			type: "string",
			required: true,
			description: "发起关联的票，必须是本项目的。"
		},
		relatedId: {
			type: "string",
			required: true,
			description: "被指向的那张票（可为同项目或跨项目工单）。"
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
		if (!related) throw new Error("关联目标工单不存在");
		if (ticket.id === related.id) throw new Error("工单不能关联自己");
		await db.ticketLink.link(ticket.id, related.id, args.kind, (/* @__PURE__ */ new Date()).toISOString());
		if (args.kind === "depends" && !["done", "cancelled"].includes(related.status)) await db.ticket.setOpenStatus(ticket.id, "queued", (/* @__PURE__ */ new Date()).toISOString());
		return `linked ${ticket.id} -[${args.kind}]-> ${related.id}`;
	}
});
const stop_ticket = defineTool({
	name: "stop_ticket",
	description: "按人的明确要求取消工单，并撤回其排队或运行中的 Worker。",
	parameters: {
		ticketId: {
			type: "string",
			required: true,
			description: "要停的票。"
		},
		triggerId: {
			type: "string",
			required: true,
			description: "人说停的那条触发：必须是本票来源或跟进话题中的人类触发，或已验证管理员发出的触发。"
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
		return `cancelled ${(await ticketStop.stop({
			ticketId: ticket.id,
			projectId: identity.projectId,
			triggerId: refs.resolve("tr", args.triggerId),
			reason: args.reason
		})).ticketId}`;
	}
});
const retry_ticket = defineTool({
	name: "retry_ticket",
	description: "重开卡住的票：结束旧 Worker，开一个新的。对失败或未汇报就结束回合的票有效。",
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
		const refs = await references.load(identity);
		try {
			const result = await worker$1.retryTicket(ticket.id);
			await worker$1.reconcile();
			return `retried worker=${refs.short("s", result.workerId)} · ${result.ticketId} · status=${result.status}`;
		} catch (error) {
			const code = error instanceof Error ? error.message : "";
			if (code === "ticket_not_retryable") throw new Error("只允许重试失败或未汇报结束的 Worker");
			if (code === "processing_paused") throw new Error("全局处理已暂停，恢复处理后再重试");
			throw error;
		}
	}
});
const close_ticket = defineTool({
	name: "close_ticket",
	description: "在确认无需改代码即可收口时（例如已在目标分支修复、纯调研/排查结论已明确、无需开 PR）直接将本项目工单结案为 done，写入交付摘要、清理工作树、归档已结束 Worker 并推送结果通知。存在运行中/排队中 Worker 或未关闭 PR 时拒绝。",
	parameters: {
		ticketId: {
			type: "string",
			required: true,
			description: "要直接结案的工单号，必须是本项目的未结束工单。"
		},
		summary: {
			type: "string",
			required: true,
			description: "面向人类的结案结论摘要（说明为何无需改代码或排查结论）。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "单行回执：已结案的工单号与状态。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (identity?.role !== "manager" || !identity.projectId) throw new Error("仅项目编排可调用");
		const closedTicket = await worker$1.closeTicketWithoutChanges(args.ticketId, identity.projectId, args.summary);
		return `closed ${closedTicket.id} · status=${closedTicket.status}`;
	}
});
const set_ticket_delivery_mode = defineTool({
	name: "set_ticket_delivery_mode",
	description: "切换本项目未结束工单的交付模式（例如 task 非代码任务中途确认需要改代码交付时升级为 code）。",
	parameters: {
		ticketId: {
			type: "string",
			required: true,
			description: "要调整的工单号，必须是本项目的未结束工单。"
		},
		deliveryMode: {
			type: "string",
			enum: ["code", "task"],
			required: true,
			description: "目标交付模式：code 代码交付（需人工审 Diff/PR 合入）或 task 非代码执行（交付即自动 done）。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "单行回执：已更新后的工单号与交付模式。"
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
		const nextMode = args.deliveryMode;
		const updated = await db.ticket.setDeliveryMode(ticket.id, nextMode);
		if (!updated) throw new Error("工单已结束");
		return `updated ${updated.id} · deliveryMode=${updated.deliveryMode}`;
	}
});
// src/ai/manager/tools/worker.ts
function workerBranch(rawBranch) {
	const branch = rawBranch?.trim().replace(/^dsh\//, "");
	if (!branch) throw new Error("使用独立工作树时必须指定 branch");
	return `dsh/${branch}`;
}
async function resolveWorkerRepositories(projectId, ticketId, requested) {
	let projectRepos = await db.repository.listByProject(projectId);
	let enabled = projectRepos.filter((repo) => repo.enabled === 1);
	if (!enabled.length) {
		await repository.ensureDefaultWorkspace(projectId);
		projectRepos = await db.repository.listByProject(projectId);
		enabled = projectRepos.filter((repo) => repo.enabled === 1);
	}
	const uniqueRequested = requested ? [...new Set(requested.map((id) => id.trim()).filter(Boolean))] : [];
	if (uniqueRequested.length) {
		const byId = new Map(projectRepos.map((repo) => [repo.id, repo]));
		const bySlug = new Map(projectRepos.map((repo) => [repo.slug, repo]));
		const selected = [];
		const seen = /* @__PURE__ */ new Set();
		for (const key of uniqueRequested) {
			const repo = byId.get(key) ?? bySlug.get(key);
			if (!repo) throw new Error(`仓库 "${key}" 不属于当前项目或不存在`);
			if (!repo.enabled) throw new Error(`仓库 "${repo.slug}" 已停用，不能挂载给 Worker`);
			if (!seen.has(repo.id)) {
				seen.add(repo.id);
				selected.push(repo);
			}
		}
		const existing = await db.ticketRepository.listByTicket(ticketId);
		for (const row of existing) if (!seen.has(row.repositoryId) && !row.worktreePath && !row.prUrl && row.status === "pending") await db.ticketRepository.detach(ticketId, row.repositoryId);
		await db.ticketRepository.attachMany(ticketId, selected.map((repo) => repo.id));
		return selected.map((repo) => repo.slug);
	}
	const existing = await db.ticketRepository.listWithRepositoryByTicket(ticketId);
	if (existing.length) return existing.map((repo) => repo.repositorySlug);
	if (enabled.length === 1) {
		await db.ticketRepository.attachMany(ticketId, [enabled[0].id]);
		return [enabled[0].slug];
	}
	throw new Error(`当前项目绑定了多个已启用仓库（${enabled.map((repo) => repo.slug).join(", ")}），禁止隐式全仓挂载：请显式传入 repositoryIds 指定参与仓库。`);
}
const dispatch_worker = defineTool({
	name: "dispatch_worker",
	description: "给本项目的一张票拉起单 Worker，在参与仓库的独立 worktree 中协同执行；普通非 Git 目录项目不支持 worktree（会提示需要 Git），请传 worktree: false 直接在该目录执行，系统不会自动 git init。复用工单已绑仓库或显式指定 repositoryIds[]（多仓项目禁止隐式全仓挂载）。人工触发或人工跟进的任务优先派工，并发槽位满时自动排队。",
	parameters: {
		ticketId: {
			type: "string",
			required: true,
			description: "要开跑的票，必须是本项目的。"
		},
		repositoryIds: {
			type: "array",
			items: { type: "string" },
			description: "可选本工单参与的仓库 ID 或 slug 列表（须属于本项目且已启用）。省略时复用工单已绑仓库或单仓项目的唯一仓库；多仓项目未绑仓时必填。"
		},
		worktree: {
			type: "boolean",
			description: "默认 true，为参与仓库创建本票独立 worktree（需要参与目录是 Git 仓库）。仅在发布版本、用户明确要求直推当前分支，或参与目录是普通非 Git 目录时传 false（原目录直接执行，不创建分支/PR）。"
		},
		branch: {
			type: "string",
			description: "使用独立工作树时必填，传描述改动的英文短语，自动加 dsh/ 前缀（已带 dsh/ 不会重复添加）。worktree 为 false 时不传。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "单行回执：Worker 短 id、票号、状态、分支与参与仓库。"
		},
		render: (_args, value) => [{
			type: "text",
			text: value
		}]
	},
	execute: async (args, exec) => {
		const identity = await session.resolve(exec.agent?.session.id ?? "");
		if (identity?.role !== "manager" || !identity.projectId) throw new Error("仅项目编排可调用");
		if (await processing.isPaused()) throw new Error("全局处理已暂停，恢复处理后再派工");
		const isolated = args.worktree ?? true;
		if (!isolated && args.branch !== void 0) throw new Error("worktree 为 false 时使用原仓库当前分支，不要指定 branch");
		const targetBranch = isolated ? workerBranch(args.branch) : void 0;
		if (targetBranch && !/^[\w./-]+$/.test(targetBranch)) throw new Error("分支名只能是 ASCII");
		const refs = await references.load(identity);
		const current = await db.ticket.requireOpen(args.ticketId, identity.projectId);
		const decision = await authorization.recheck(current.id);
		if (!decision.allowed) throw new Error(authorizationDenialMessage(current.id, decision.reason));
		const repoSlugs = await resolveWorkerRepositories(identity.projectId, current.id, args.repositoryIds);
		const boundRepos = await db.ticketRepository.listWithRepositoryByTicket(current.id);
		if (isolated) {
			const nonGit = [];
			for (const bound of boundRepos) if (!await repository.gitAvailable(bound.repositoryId)) nonGit.push(bound.repositorySlug);
			if (nonGit.length) throw new Error(`普通目录项目不支持 Git worktree：${nonGit.join("、")} 不是 Git 仓库，无法创建独立工作树或分支。请改用 worktree: false 直接在该目录内执行（系统不会自动 git init，也不走分支/PR 流程）；如需独立工作树，请由用户自行在目录中执行 git init。`);
		}
		if (targetBranch) {
			const now = (/* @__PURE__ */ new Date()).toISOString();
			for (const bound of boundRepos) await db.ticketRepository.setWorktree(current.id, bound.repositoryId, {
				worktreePath: bound.worktreePath,
				branch: targetBranch,
				baseBranch: bound.baseBranch
			}, now);
		}
		const priority = await worker$1.queuePriority(current.id);
		const worker = await db.worker.queue(current.id, identity.projectId, !isolated, false, priority);
		if (worker.status === "running" && session.isArchived(worker.id)) await db.worker.requeue(worker.id);
		await triggerRouting.claimPendingForTicket(current.id);
		await worker$1.reconcile();
		const result = (await db.worker.listByTicket(current.id)).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)).at(-1) ?? await db.worker.findById(worker.id);
		if (!result) throw new Error("Worker 不存在");
		const ticketRepos = await db.ticketRepository.listByTicket(current.id);
		const resultBranch = result.directCheckout === 1 ? null : ticketRepos.find((repo) => repo.branch)?.branch ?? null;
		return line(`created worker=${refs.short("s", result.id)}`, result.ticketId, `status=${result.status}`, `branch=${resultBranch ?? "null"}`, repoSlugs.length ? `repos=[${repoSlugs.join(",")}]` : void 0);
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
			default: "queue",
			description: "默认 queue（运行中 steer 到最近一步，空闲时开新回合）；interrupt 中止当前回合再 steer；reply 回答它的待答 ask。"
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
		if (await processing.isPaused()) throw new Error("全局处理已暂停，恢复处理后再发送");
		const refs = await references.load(identity);
		const worker = await db.worker.findById(refs.resolve("s", args.workerId));
		if (!worker) throw new Error("Worker 不存在");
		const ticket = await db.ticket.findById(worker.ticketId);
		if (!ticket || ticket.projectId !== identity.projectId) throw new Error("Worker 不属于当前项目");
		const mode = args.mode ?? "queue";
		if (mode === "reply") {
			const asks = (await db.inbox.listByTicket(ticket.id)).filter((row) => row.workerId === worker.id && isOpenAsk(row));
			if (asks.length !== 1 || !db.inbox.owns(asks[0], {
				type: "manager",
				projectId: identity.projectId
			})) throw new Error("reply 必须唯一对应当前项目编排待答的 ask；若该 ask 已答复或已升级，请改用 mode=\"queue\" 直接发消息给 Worker");
			const now = (/* @__PURE__ */ new Date()).toISOString();
			await db.inbox.answerScoped(asks[0].id, args.text, {
				type: "manager",
				projectId: identity.projectId
			}, now);
			if (askWait.resolveAnswered(asks[0].id, args.text)) {
				await db.inbox.finishAnswer(asks[0].id, now);
				return `answered ${refs.short("i", asks[0].id)} · done · delivery=in_process`;
			}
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
		await db.worker.clearRetry(worker.id, true);
		await session.activate(worker.id);
		await db.worker.resume(worker.id, (/* @__PURE__ */ new Date()).toISOString());
		await session.send(worker.id, refs.text(args.text), mode === "interrupt" ? "interrupt" : "wake");
		await db.worker.resume(worker.id, (/* @__PURE__ */ new Date()).toISOString());
		await triggerRouting.claimPendingForTicket(ticket.id);
		return `queued worker=${refs.short("s", worker.id)} · mode=${mode}`;
	}
});
const view = defineTool({
	name: "view",
	description: "读 Worker 会话正文，分片返回。这不是 report —— report 是阶段收口通道。",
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
	description: "取消 Worker：运行中中断当前回合，排队中撤回排队且不再自动启动。",
	parameters: {
		workerId: {
			type: "string",
			required: true,
			description: "要取消的 Worker。"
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
		if (worker.status === "queued") {
			const outcome = await worker$1.withdraw(worker.id);
			if (outcome === "missing") throw new Error("Worker 不存在");
			if (outcome === "ended") throw new Error("Worker 已结束");
			if (outcome === "withdrawn") return `accepted worker=${refs.short("s", worker.id)} · cancelled`;
		}
		await session.cancel(worker.id, args.keepInbox);
		await db.worker.clearRetry(worker.id);
		return `accepted worker=${refs.short("s", worker.id)} · cancelled`;
	}
});
const archive_worker = defineTool({
	name: "archive_worker",
	description: "归档本项目已结束（status=ended）的 Worker 执行会话，使其从 DSH 侧栏移除且不再接收 send；保留 Worker 记录、工单、汇报、Timeline 及工作树/分支记录。已归档时幂等返回。",
	parameters: { workerId: {
		type: "string",
		required: true,
		description: "要归档的 Worker（支持 s: 短 ID）。"
	} },
	output: {
		schema: {
			type: "string",
			description: "单行回执：已归档的 Worker 短 id 与票号。"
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
		const { worker, alreadyArchived } = await worker$1.archiveWorker(refs.resolve("s", args.workerId), identity.projectId);
		return line(`archived worker=${refs.short("s", worker.id)}`, worker.ticketId, alreadyArchived ? "already_archived" : void 0);
	}
});
const list_worker = defineTool({
	name: "list_worker",
	description: "列出本项目还能接消息的 Worker 和当前回合状态（detailed 返回 JSON 字符串，在 run_code 中请用 JSON.parse 解析）。running 表示正在跑；inactive 表示没有回合在跑，可以 send 继续。会话已归档的不会列出。",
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
			if (["done", "cancelled"].includes(ticket.status)) continue;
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
	optionalWorkerSkillRoot(name) {
		const root = join(packageRoot(), "assets", "skills-worker-optional", name);
		return existsSync(join(root, "SKILL.md")) ? root : null;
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
	},
	async installOptionalWorkerSkill(ctx, name, enabled) {
		const root = skill.optionalWorkerSkillRoot(name);
		if (!root) return () => void 0;
		const { FileSystemSkillProvider } = await import("@deepseek-ai/dsh-skill-filesystem");
		const fiber = ctx.plugin({
			name: `supermesh-worker-optional-${name}`,
			inject: ["skills"],
			apply(scope) {
				scope.skills.registerProvider((control) => {
					const files = new FileSystemSkillProvider(scope, control, {
						providerName: `supermesh-worker-optional-${name}`,
						includeDefaultRoots: false,
						customSkillDirs: [root],
						watch: false
					});
					return {
						name: files.name,
						list: async (options) => await enabled() ? files.list(options) : [],
						get: async (candidate, options) => await enabled() ? files.get(candidate, options) : void 0
					};
				});
			}
		});
		await fiber.await();
		return () => fiber.dispose();
	}
});
// src/ai/manager/index.ts
const manager = definePreset({
	id: "manager",
	name: "项目编排",
	description: "一个项目一个（管理绑定的 1..N 个仓库）：派单 Worker 在参与仓库本地 worktree 中协同执行、看 Timeline 与汇报、收尾交付。不写代码。",
	instruction: composePrompt("manager"),
	order: 5,
	tools: [
		read_channel,
		send_channel,
		inbox_read,
		inbox_list,
		inbox_kill,
		report$1,
		ask$1,
		escalate,
		hand_back_trigger,
		list_repositories,
		list_ticket$1,
		link_ticket,
		link_context_thread,
		unlink_context_thread,
		stop_ticket,
		close_ticket,
		retry_ticket,
		set_ticket_delivery_mode,
		dispatch_worker,
		send,
		view,
		cancel,
		archive_worker,
		list_worker
	],
	plugins: [
		agentInstructions,
		compaction,
		commandGoal,
		progressUpdates,
		{
			...skillFilesystem,
			config: { customSkillDirs: skill.roots("manager") }
		},
		timeContext,
		toolBash,
		toolRegistryPtc,
		toolFsRead,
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
	description: "回答下面升上来的 ask，或由前台接待/主编排代为结案或关闭用户侧待答卡片（传入 dismiss: true 可直接忽略并关闭异常/过期提问卡）。回答后由投递队列送回发起方，Worker 这一轮已结束也会被重新拉起。",
	parameters: {
		askId: {
			type: "string",
			required: true,
			description: "要回答或关闭的那条 ask 的 Inbox id（支持 i: 短 ID）。"
		},
		text: {
			type: "string",
			description: "答案正文或关闭原因。普通回答时必填；dismiss=true 时可选。"
		},
		dismiss: {
			type: "boolean",
			description: "true 时关闭/忽略用户侧待答提问卡（原地更新飞书卡片并级联收口关联 ask），不把正文当作有效答复送回执行层。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "单行回执：答案已记录并进入投递队列，或待答卡片已关闭。"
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
		const text = (args.text ?? "").trim();
		const target = await db.inbox.findById(askId);
		const now = (/* @__PURE__ */ new Date()).toISOString();
		if (args.dismiss) {
			const reason = text || "已由编排关闭/撤回该提问";
			const outcome = await inbox.dismissAskByScope(askId, scope, reason, now);
			if (!outcome) throw new Error("提问已处理或已关闭");
			for (const item of [outcome.inbox, ...outcome.related]) if (item.externalMessageId && item.channelId && isChatChannelId(item.channelId)) {
				const channel = chat.getChannel(item.channelId);
				const buildAskClosed = channel?.driver.facets.interactive?.buildAskClosedCard;
				if (buildAskClosed && channel?.updateMessage) await channel.updateMessage(item.externalMessageId, buildAskClosed({
					question: item.message,
					status: "dismissed",
					note: reason
				})).catch(() => void 0);
			}
			return `dismissed ${refs.short("i", askId)} · cancelled`;
		}
		if (target && target.type === "user" && target.kind === "ask" && isOpenAsk(target) && (identity.role === "reception" || identity.role === "orchestrator") && (!identity.mainAgentId || !target.mainAgentId || target.mainAgentId === identity.mainAgentId)) {
			if (!text) throw new Error("回答待答问题时必须提供 text");
			if (!await inbox.answerAskByUser(askId, text, now)) throw new Error("提问已处理或已关闭");
			if (target.externalMessageId && target.channelId && isChatChannelId(target.channelId)) {
				const channel = chat.getChannel(target.channelId);
				const buildAskClosed = channel?.driver.facets.interactive?.buildAskClosedCard;
				if (buildAskClosed && channel?.updateMessage) await channel.updateMessage(target.externalMessageId, buildAskClosed({
					question: target.message,
					status: "answered",
					answer: text,
					note: "已收口回答"
				})).catch(() => void 0);
			}
			await inbox.deliverAnswers();
			return `answered ${refs.short("i", askId)} · done · delivery=queued`;
		}
		if (!text) throw new Error("回答待答问题时必须提供 text");
		const answered = await db.inbox.answerScoped(askId, text, scope, now);
		if (askWait.resolveAnswered(askId, text)) {
			if (answered.origin === "worker") await db.inbox.finishAnswer(askId, now);
			else await db.inbox.settleAnswer(askId, now);
		}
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
	description: "写入或更新一条持久记忆（默认单条上限 500 字、总条数 40 条、总字数 8000 字，具体以 memory_list 配额为准）。仅保存跨会话仍有效的长期事实、人物偏好、群聊约定或重要决策；临时寒暄或一次性的工单过程不要写入。传 id 表示就地更新/合并已有条目。",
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
// src/ai/_shared/tools/mesh.ts
async function currentRoom(chatId) {
	return bot.roomContext(chatId);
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
function formatAskWaitResult(refs, askId, outcome) {
	if (outcome.status === "answered") return `answered ${refs.short("i", askId)} · ${outcome.answer}`;
	if (outcome.status === "dismissed") return `dismissed ${refs.short("i", askId)} · ${outcome.reason}`;
	return `interrupted ${refs.short("i", askId)} · reason=${outcome.reason}${outcome.detail ? ` (${outcome.detail})` : ""} · 原提问保持待答，处理完新消息后可传 waitAskId="${refs.short("i", askId)}" 继续等待`;
}
function summarizeVisualNote(visual) {
	const parts = [];
	if (visual.headline?.trim()) parts.push(`结论：${visual.headline.trim()}`);
	if (visual.steps?.length) parts.push(`步骤(${visual.steps.length})：${visual.steps.map((step) => step.title).slice(0, 4).join(" → ")}`);
	if (visual.visuals?.length) parts.push(`图表(${visual.visuals.length})：${visual.visuals.map((item) => `${item.kind}:${item.title}`).slice(0, 3).join("、")}`);
	return `[附带可视化块] ${parts.join("；") || "含结构化可视化内容"}（转交 ask_user 时可同步附带 visual 参数）`;
}
const ask_user = defineTool({
	name: "ask_user",
	description: "向人类提问或发起建单审批确认（前台接待直接发出，主编排在聊天话题自动中继前台发声）。仅支持人类触发；机器人成员（如 Chief）不是人类或主编排，不能用 ask_user 向机器人发问。省略 triggerId 时仅留在 Web 行动中心。",
	parameters: {
		...questionParameters,
		question: {
			type: "string",
			description: "用一句话提问，选项放在 options，不在问题中编号。首次提问必填；传 waitAskId 恢复等待时可省略。"
		},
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
		},
		waitAskId: {
			type: "string",
			description: "恢复等待此前被中断的待答 ask（传原 ask 短 ID 或完整 ID）。"
		},
		wait: {
			type: "boolean",
			description: "是否阻塞等待用户答复；运行中默认 true，传 false 仅发出后立即返回。"
		},
		visual: visualBlockParameterSpec
	},
	output: {
		schema: {
			type: "string",
			description: "单行回执：答复内容、关闭原因、打断提示或 ask 短 id 与 delivery=queued/panel。"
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
		const resumeId = args.waitAskId?.trim();
		const shouldWait = args.wait === true || args.wait !== false && (Boolean(resumeId) || Boolean(exec.toolStep));
		if (resumeId) {
			const resolvedId = refs.resolve("i", resumeId);
			const existing = await db.inbox.findById(resolvedId);
			if (!existing || existing.kind !== "ask") throw new Error("找不到对应的待答 ask");
			if (identity.mainAgentId && existing.mainAgentId && existing.mainAgentId !== identity.mainAgentId) throw new Error("该 ask 不属于当前主代理");
			if (!shouldWait) return `ask ${refs.short("i", existing.id)} · ${existing.status} · delivery=${existing.triggerId ? "queued" : "panel"}`;
			const outcome = await askWait.wait({
				askId: existing.id,
				sessionId: exec.agent?.session.id ?? "",
				scopeKey: askScopeKeyOf({
					role: identity.role,
					mainAgentId: identity.mainAgentId
				}),
				signal: exec.signal
			});
			return formatAskWaitResult(refs, existing.id, outcome);
		}
		const question = args.question?.trim();
		if (!question) throw new Error("提问必须提供 question，或传 waitAskId 恢复等待");
		const visualInput = args.visual && typeof args.visual === "object" ? args.visual : void 0;
		const triggerId = args.triggerId && refs.resolve("tr", args.triggerId);
		const approvalProject = args.approval?.projectId?.trim();
		const request = approvalProject ? {
			...args.approval,
			projectId: refs.resolve("p", approvalProject)
		} : args.approval;
		const trigger = triggerId ? await db.trigger.findById(triggerId) : null;
		if (triggerId && !trigger) throw new Error("触发不存在");
		if (trigger && !trigger.human) throw new Error("ask_user 仅支持向人类提问，不能发给聊天机器人成员（如 Chief）；回复 Bot 委托请用 send_channel 的 answer/result，面向主编排的内部请示请用 delegate_to_orchestrator 或内部 ask / escalate。");
		const thread = trigger ? await db.thread.findById(trigger.threadId) : null;
		if (trigger && (!thread || thread.kind === "ci" || thread.kind !== "chat" && !thread.url)) throw new Error("该触发没有可回复地址");
		const isMessagingChannel = Boolean(thread && (isChatChannelId(thread.channelId) || isBotChannelId(thread.channelId)));
		const triggerAuthority = trigger && thread?.kind === "chat" && isMessagingChannel ? await resolveChatTriggerAuthority(trigger, thread) : null;
		if (request && trigger && thread?.kind === "chat" && isMessagingChannel && Boolean(trigger.mentioned)) {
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
			const relayDetail = visualInput ? [args.detail?.trim(), summarizeVisualNote(visualInput)].filter(Boolean).join("\n") : args.detail;
			const { row, mainAgentId } = await relayChatAskToReception({
				origin: "orchestrator",
				mainAgentId: identity.mainAgentId ?? thread.mainAgentId ?? null,
				projectId,
				triggerId: trigger.id,
				threadId: thread.id,
				question,
				summary: args.summary,
				detail: relayDetail,
				options: args.options,
				multiSelect: args.multiSelect,
				allowCustom: args.allowCustom,
				approval
			});
			if (visualInput) await deliverable.saveVisualPackage(row.id, visualInput, {
				title: approval?.title || question.slice(0, 60),
				summary: approval?.summary || question
			}).catch(() => void 0);
			inbox.deliver().catch(() => void 0);
			if (shouldWait) {
				const outcome = await askWait.wait({
					askId: row.id,
					sessionId: exec.agent?.session.id ?? "",
					scopeKey: askScopeKeyOf({
						role: identity.role,
						mainAgentId: identity.mainAgentId
					}),
					signal: exec.signal
				});
				return formatAskWaitResult(refs, row.id, outcome);
			}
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
		}, approval ? { question } : {
			...args,
			question
		});
		if (visualInput) await deliverable.saveVisualPackage(row.id, visualInput, {
			title: approval?.title || question.slice(0, 60),
			summary: approval?.summary || question
		}).catch(() => void 0);
		if (approval && trigger && thread?.kind === "chat" && (isChatChannelId(thread.channelId) || isBotChannelId(thread.channelId))) {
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
					question,
					payload: approval,
					skipRateLimit: triggerAuthority?.canDispatch === true
				});
			} catch (error) {
				await db.inbox.markDone(row.id, (/* @__PURE__ */ new Date()).toISOString()).catch(() => void 0);
				throw error;
			}
			(isBotChannelId(thread.channelId) ? bot.getChannel(thread.channelId) : chat.getChannel(thread.channelId))?.publish(row.id).catch(() => void 0);
		} else if (trigger && thread?.kind === "chat" && (isChatChannelId(thread.channelId) || isBotChannelId(thread.channelId))) (isBotChannelId(thread.channelId) ? bot.getChannel(thread.channelId) : chat.getChannel(thread.channelId))?.publish(row.id).catch(() => void 0);
		if (shouldWait) {
			const outcome = await askWait.wait({
				askId: row.id,
				sessionId: exec.agent?.session.id ?? "",
				scopeKey: askScopeKeyOf({
					role: identity.role,
					mainAgentId: identity.mainAgentId
				}),
				signal: exec.signal
			});
			return formatAskWaitResult(refs, row.id, outcome);
		}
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
	description: "自主调优聊天渠道全局或单群的非安全类旁听配置（关注主题、忽略闲聊主题、立即触发关键词、补充指令、群聊旁听开关、场景预设 inherit/quiet/smart/active、评估间隔与消息条数、以及渠道级静默防抖/冷却时间/小时预算）。支持增量增删与直接生效，每次修改均写入完整审计日志。严禁修改管理员、黑白名单、成员权限档位、建单审批策略或渠道凭据。",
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
		passiveGroupEnabled: {
			type: "boolean",
			description: "开启或关闭群聊被动旁听开关（单群或渠道全局均可调整）。"
		},
		scenarioPreset: {
			type: "string",
			enum: [
				"inherit",
				"quiet",
				"smart",
				"active"
			],
			description: "群聊/渠道旁听场景预设：inherit（单群跟随渠道全局）、quiet（安静助手）、smart（智能旁听）、active（活跃值守）。"
		},
		passiveIntervalSeconds: {
			type: "integer",
			description: "旁听时间间隔阈值（秒，自动限定在 10–3600）。"
		},
		passiveMessageCount: {
			type: "integer",
			description: "旁听累计消息条数阈值（自动限定在 1–200）。"
		},
		quietSeconds: {
			type: "integer",
			description: "渠道级发言静默防抖秒数（0–3600，仅 scope=channel 或未指定群聊时可用）。"
		},
		cooldownSeconds: {
			type: "integer",
			description: "渠道级旁听冷却时间（秒，0–86400，仅 scope=channel 或未指定群聊时可用）。"
		},
		hourlyBudget: {
			type: "integer",
			description: "渠道级每小时旁听评估预算上限（0–1000，0 表示不限；仅 scope=channel 或未指定群聊时可用）。"
		},
		reason: {
			type: "string",
			required: true,
			description: "简明说明本次调整旁听配置的原因，将写入变更日志供人工追溯。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "更新后的群聊旁听配置与变更记录 JSON。"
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
		if (args.hourlyBudget !== void 0 && (!Number.isFinite(args.hourlyBudget) || args.hourlyBudget < 0 || args.hourlyBudget > 1e3)) throw new Error("hourlyBudget 必须是 0–1000 之间的数字");
		if (!(args.instructions !== void 0 || args.addFocusTopics !== void 0 || args.removeFocusTopics !== void 0 || args.replaceFocusTopics !== void 0 || args.addIgnoreTopics !== void 0 || args.removeIgnoreTopics !== void 0 || args.replaceIgnoreTopics !== void 0 || args.addTriggerKeywords !== void 0 || args.removeTriggerKeywords !== void 0 || args.replaceTriggerKeywords !== void 0 || args.passiveGroupEnabled !== void 0 || args.scenarioPreset !== void 0 || args.passiveIntervalSeconds !== void 0 || args.passiveMessageCount !== void 0 || args.quietSeconds !== void 0 || args.cooldownSeconds !== void 0 || args.hourlyBudget !== void 0)) throw new Error("至少需要提供一项旁听规则或旁听参数修改项");
		const refs = await references.load(identity);
		const target = await observerTarget(refs, {
			threadId: args.threadId,
			channelId: args.channelId,
			chatId: args.chatId
		});
		return shortJson(refs, await chat.updateObserverCriteria({
			...target,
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
			...args.passiveGroupEnabled !== void 0 ? { passiveGroupEnabled: args.passiveGroupEnabled } : {},
			...args.scenarioPreset !== void 0 ? { scenarioPreset: args.scenarioPreset } : {},
			...args.passiveIntervalSeconds !== void 0 ? { passiveIntervalSeconds: args.passiveIntervalSeconds } : {},
			...args.passiveMessageCount !== void 0 ? { passiveMessageCount: args.passiveMessageCount } : {},
			...args.quietSeconds !== void 0 ? { quietSeconds: args.quietSeconds } : {},
			...args.cooldownSeconds !== void 0 ? { cooldownSeconds: args.cooldownSeconds } : {},
			...args.hourlyBudget !== void 0 ? { hourlyBudget: args.hourlyBudget } : {},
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
		const refs = await references.load(identity);
		const trigger = await db.trigger.findById(refs.resolve("tr", args.triggerId.trim()));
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
// src/ai/orchestrator/tools/project.ts
const REMOTE_URL_PATTERN = /^(?:https?:\/\/|ssh:\/\/|git:\/\/|git@[\w.-]+:)\S+$/i;
const SOURCE_KIND_LABELS = {
	local: "绑定本地已有目录（local，支持 Git 仓库或普通非 Git 目录）",
	clone: "克隆远端仓库（clone）",
	init: "初始化新本地仓库（init）"
};
const list_projects = defineTool({
	name: "list_projects",
	description: "列出独立目录/仓库与分组项目，包含远端及纯本地 Git 仓库、普通非 Git 目录。同一分组的所有仓库与目录作为一个项目处理，共用 projectId。可按 projectId 查看单个项目，或筛选仅启用项目。",
	parameters: {
		projectId: {
			type: "string",
			description: "可选项目 ID（p: 短 ID 或完整 ID），省略则列出全部项目。"
		},
		enabledOnly: {
			type: "boolean",
			description: "true 时仅返回已启用的项目及其已启用的仓库；默认返回全部以便核查状态。"
		},
		response_format: responseFormat
	},
	output: {
		schema: {
			type: "string",
			description: "项目与绑定仓库清单；detailed 返回完整 JSON。"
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
		const projectId = args.projectId?.trim() ? refs.resolve("p", args.projectId.trim()) : void 0;
		const visible = await db.project.listVisible(Boolean(args.enabledOnly));
		const projects = projectId ? visible.filter((project) => project.id === projectId) : visible;
		if (projectId && !projects.length) throw new Error("项目不存在");
		const repos = await db.repository.listByProjectIds(projects.map((project) => project.id));
		const byProject = /* @__PURE__ */ new Map();
		for (const repo of repos) {
			if (args.enabledOnly && !repo.enabled) continue;
			const list = byProject.get(repo.projectId);
			if (list) list.push(repo);
			else byProject.set(repo.projectId, [repo]);
		}
		const items = await Promise.all(projects.map(async (project) => ({
			id: project.id,
			name: project.name,
			isGroup: Boolean(project.isGroup),
			enabled: Boolean(project.enabled),
			defaultMainAgentId: project.defaultMainAgentId,
			repositories: await Promise.all((byProject.get(project.id) ?? []).map(async (repo) => ({
				id: repo.id,
				name: repo.name,
				slug: repo.slug,
				directory: repo.directory,
				remoteUrl: repo.remoteUrl,
				defaultBranch: repo.defaultBranch,
				sourceKind: repo.sourceKind,
				enabled: Boolean(repo.enabled),
				gitAvailable: await worktree.isGitRepository(repo.directory)
			})))
		})));
		if (wantsDetailed(args.response_format)) return shortJson(refs, { projects: items });
		const view = shortenValue(refs, items, "p");
		const lines = [toon({ projects: view.map((project) => ({
			id: project.id,
			name: project.name,
			isGroup: project.isGroup,
			enabled: project.enabled,
			repoCount: project.repositories.length
		})) })];
		for (const project of view) {
			if (!project.repositories.length) continue;
			lines.push(toon({ [`repos:${project.id}`]: project.repositories.map((repo) => ({
				id: repo.id,
				slug: repo.slug,
				name: repo.name,
				sourceKind: repo.sourceKind,
				enabled: repo.enabled,
				defaultBranch: repo.defaultBranch ?? null,
				directory: repo.directory,
				remoteUrl: repo.remoteUrl ?? null,
				gitAvailable: repo.gitAvailable
			})) }));
		}
		return lines.join("\n");
	}
});
const create_project = defineTool({
	name: "create_project",
	description: "创建一个空分组，组内仓库按同一个项目处理。添加独立仓库无需先建组，直接调用 request_add_repository 经人类确认。",
	parameters: {
		name: {
			type: "string",
			required: true,
			description: "项目展示名（非空）。"
		},
		defaultMainAgentId: {
			type: "string",
			description: "可选默认归属主代理 ID；省略则默认归属当前主编排所在主代理。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "单行回执：新建项目的短 ID 与名称。"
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
		const name = args.name.trim();
		if (!name) throw new Error("项目名称不能为空");
		const project = await db.project.createProject({
			id: randomUUID(),
			name,
			isGroup: 1,
			enabled: 1,
			defaultMainAgentId: args.defaultMainAgentId?.trim() || identity.mainAgentId || null
		});
		return line(`created project=${(await references.load(identity)).short("p", project.id)}`, `name=${project.name}`, "enabled=true");
	}
});
const request_add_repository = defineTool({
	name: "request_add_repository",
	description: "向人类发起「新增/绑定本地目录（local，支持 Git 仓库或普通非 Git 目录，不会自动 git init）、克隆远端仓库（clone）或初始化新本地仓（init）」的确认请求。本工具绝不直接写盘或执行 Git 操作，而是创建带 actionKind=repo_add 的人类确认单（聊天渠道发确认卡，Web 同步进入行动中心），仅在人类明确批准后由后端自动执行落地。",
	parameters: {
		sourceKind: {
			type: "string",
			enum: [
				"local",
				"clone",
				"init"
			],
			required: true,
			description: "目录/仓库来源：local=绑定已有本地目录（Git 仓库或普通非 Git 目录），clone=克隆远端 URL，init=在受控目录初始化新本地仓。"
		},
		projectId: {
			type: "string",
			description: "目标已有项目 ID（p: 短 ID 或完整 ID）；与 projectName 至少提供一项。"
		},
		projectName: {
			type: "string",
			description: "省略 projectId 时用于新建项目的名称。"
		},
		directory: {
			type: "string",
			description: "sourceKind=local 时必填已有本地目录绝对路径（Git 仓库或普通目录均可）；clone/init 可选目标目录（拒绝 /、$HOME、$DSH_HOME 等敏感路径）。"
		},
		url: {
			type: "string",
			description: "sourceKind=clone 时必填远端仓库地址（支持 http/https/ssh/git）。"
		},
		name: {
			type: "string",
			description: "sourceKind=init 时必填仓库名；local/clone 可选展示名。"
		},
		slug: {
			type: "string",
			description: "可选同项目内唯一的仓库 slug（用于派工提示与工作树记录）。"
		},
		defaultBranch: {
			type: "string",
			description: "可选默认分支名（如 main）。"
		},
		triggerId: {
			type: "string",
			description: "可选来源触发 ID（tr: 短 ID）；传入后会在对应聊天渠道发确认卡，省略则仅留在 Web 行动中心。"
		},
		reason: {
			type: "string",
			description: "向人类说明为什么需要接入该仓库的简短理由。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "单行回执：已创建的 repo_add 人类确认单短 ID 与投递方式。"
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
		const sourceKind = args.sourceKind;
		const rawProjectId = args.projectId?.trim();
		const projectName = args.projectName?.trim();
		if (!rawProjectId && !projectName) throw new Error("必须提供 projectId 或 projectName 之一");
		const project = rawProjectId ? await db.project.findById(refs.resolve("p", rawProjectId)) : void 0;
		if (rawProjectId && !project) throw new Error("目标项目不存在");
		const rawDirectory = args.directory?.trim();
		let normalizedDirectory;
		if (rawDirectory) {
			if (!isAbsolute(rawDirectory)) throw new Error("directory 必须是绝对路径");
			normalizedDirectory = resolve$1(rawDirectory);
			if (isForbiddenRepoPath(normalizedDirectory)) throw new Error(`禁止绑定或操作敏感目录：${normalizedDirectory}`);
		}
		const url = args.url?.trim();
		const name = args.name?.trim();
		const slug = args.slug?.trim();
		const defaultBranch = args.defaultBranch?.trim();
		if (sourceKind === "local") {
			if (!normalizedDirectory) throw new Error("sourceKind=local 必须提供本地目录的绝对路径 directory");
			const facts = await worktree.identify(normalizedDirectory);
			if (!facts) throw new Error(`目录不存在或不是有效文件夹：${normalizedDirectory}`);
			normalizedDirectory = facts.directory;
			const existing = await db.repository.findByDirectory(normalizedDirectory);
			if (existing) throw new Error(`目录 ${normalizedDirectory} 已绑定到仓库 ${existing.name}（${existing.id}）`);
		} else if (sourceKind === "clone") {
			if (!url || !REMOTE_URL_PATTERN.test(url)) throw new Error("sourceKind=clone 必须提供合法的远端仓库地址（http/https/ssh/git）");
		} else if (sourceKind === "init") {
			if (!name) throw new Error("sourceKind=init 必须提供仓库名称 name");
		}
		const triggerId = args.triggerId?.trim() ? refs.resolve("tr", args.triggerId.trim()) : void 0;
		const trigger = triggerId ? await db.trigger.findById(triggerId) : null;
		if (triggerId && !trigger) throw new Error("触发不存在");
		const thread = trigger ? await db.thread.findById(trigger.threadId) : null;
		if (trigger && (!thread || thread.kind === "ci" || thread.kind !== "chat" && !thread.url)) throw new Error("该触发没有可回复地址");
		const payload = {
			sourceKind,
			...project ? {
				projectId: project.id,
				projectName: project.name
			} : { projectName },
			...normalizedDirectory ? { directory: normalizedDirectory } : {},
			...url ? { url } : {},
			...name ? { name } : {},
			...slug ? { slug } : {},
			...defaultBranch ? { defaultBranch } : {}
		};
		const targetProjectLabel = project ? `${project.name}（已有项目）` : `${projectName}（将新建项目）`;
		const message = [
			`申请接入本地目录/仓库，请人类确认后自动执行落地：`,
			`- 目标项目：${targetProjectLabel}`,
			`- 接入方式：${SOURCE_KIND_LABELS[sourceKind]}`,
			...name ? [`- 仓库名称：${name}`] : [],
			...slug ? [`- 工作区目录名（slug）：${slug}`] : [],
			...normalizedDirectory ? [`- 本地路径：${normalizedDirectory}`] : [],
			...url ? [`- 远端地址：${url}`] : [],
			...defaultBranch ? [`- 默认分支：${defaultBranch}`] : [],
			...args.reason?.trim() ? [`- 说明：${args.reason.trim()}`] : []
		].join("\n");
		const mainAgentId = identity.mainAgentId ?? thread?.mainAgentId ?? null;
		const dedupeKey = `repo_add:${digest([
			mainAgentId,
			trigger?.id ?? null,
			JSON.stringify(payload)
		])}`;
		const row = await db.inbox.enqueueAsk({
			type: "user",
			origin: "orchestrator",
			mainAgentId,
			projectId: project?.id ?? null,
			triggerId: trigger?.id ?? null,
			threadId: thread?.id ?? null,
			title: `确认接入仓库（${sourceKind}）：${name ?? slug ?? url ?? normalizedDirectory ?? targetProjectLabel}`,
			message,
			dedupeKey,
			actionKind: "repo_add",
			actionPayload: JSON.stringify({
				...payload,
				reason: args.reason?.trim()
			})
		});
		if (trigger && thread?.kind === "chat") {
			if (isBotChannelId(thread.channelId)) bot.getChannel(thread.channelId)?.publish(row.id).catch(() => void 0);
			else if (isChatChannelId(thread.channelId)) chat.getChannel(thread.channelId)?.publish(row.id).catch(() => void 0);
		}
		return line(`pending_confirmation ${refs.short("i", row.id)}`, "action=repo_add", `sourceKind=${sourceKind}`, `delivery=${row.triggerId ? "queued" : "panel"}`);
	}
});
const update_project_repository = defineTool({
	name: "update_project_repository",
	description: "更新已有项目或已有仓库的启用状态、名称、默认分支或所属项目绑定。仅改已有数据库记录，绝不新建、克隆或删除磁盘目录。",
	parameters: {
		projectId: {
			type: "string",
			description: "要更新的项目 ID；当同时传入 repositoryId 时，表示将该仓库改绑到此项目。"
		},
		repositoryId: {
			type: "string",
			description: "要更新的已有仓库 ID（省略时更新 projectId 对应的项目本身）。"
		},
		name: {
			type: "string",
			description: "可选新名称。"
		},
		enabled: {
			type: "boolean",
			description: "可选启停开关。"
		},
		defaultBranch: {
			type: "string",
			description: "可选默认分支名（仅传 repositoryId 时有效；传空字符串可清空）。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "单行回执：更新后的项目或仓库状态。"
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
		const repositoryId = args.repositoryId?.trim();
		const projectId = args.projectId?.trim() ? refs.resolve("p", args.projectId.trim()) : void 0;
		if (!repositoryId && !projectId) throw new Error("必须提供 projectId 或 repositoryId 之一");
		if (repositoryId) {
			if (args.name === void 0 && args.enabled === void 0 && projectId === void 0 && args.defaultBranch === void 0) throw new Error("至少需要提供 name、enabled、projectId 或 defaultBranch 中的一项");
			if (projectId && !await db.project.findById(projectId)) throw new Error("目标项目不存在");
			const updated = await repository.update(repositoryId, {
				...args.name !== void 0 ? { name: args.name.trim() } : {},
				...args.enabled !== void 0 ? { enabled: args.enabled } : {},
				...projectId !== void 0 ? { projectId } : {},
				...args.defaultBranch !== void 0 ? { defaultBranch: args.defaultBranch.trim() || null } : {}
			});
			return line(`updated repository=${updated.id}`, `slug=${updated.slug}`, `project=${refs.short("p", updated.projectId)}`, `enabled=${Boolean(updated.enabled)}`, updated.defaultBranch ? `defaultBranch=${updated.defaultBranch}` : void 0);
		}
		if (args.defaultBranch !== void 0) throw new Error("defaultBranch 仅适用于更新仓库（需提供 repositoryId）");
		if (args.name === void 0 && args.enabled === void 0) throw new Error("至少需要提供 name 或 enabled 中的一项");
		if (!await db.project.findById(projectId)) throw new Error("项目不存在");
		const nextName = args.name !== void 0 ? args.name.trim() : void 0;
		if (nextName !== void 0 && !nextName) throw new Error("项目名称不能为空");
		const updated = await db.project.save(projectId, {
			...nextName !== void 0 ? { name: nextName } : {},
			...args.enabled !== void 0 ? { enabled: args.enabled ? 1 : 0 } : {}
		});
		if (!updated) throw new Error("项目不存在");
		return line(`updated project=${refs.short("p", updated.id)}`, `name=${updated.name}`, `enabled=${Boolean(updated.enabled)}`);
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
	const resolved = await git.resolveForRemote(remoteUrl);
	if (!resolved) throw new ChannelError("unknown_repository");
	return resolved;
}
function validateUrl(repo, issueNumber, url) {
	const parsed = repo.provider.parse(url, repo.target.site);
	if (parsed.kind !== "issue") throw new ChannelError("not_issue");
	if (parsed.repository !== repo.target.repository || parsed.number !== issueNumber) throw new ChannelError("source_repository_mismatch");
}
async function resolve(projectId, repo, issueNumber, signal) {
	const { provider, channel: gitChannel, target } = repo;
	const issueTarget = {
		...target,
		kind: "issue",
		number: issueNumber
	};
	const refId = provider.threadRefId(issueTarget);
	const existing = await db.thread.findByRef(provider.id, refId);
	if (existing) {
		if (existing.kind !== "issue") throw new ChannelError("not_issue");
		if (existing.projectId && existing.projectId !== projectId) throw new ChannelError("source_repository_mismatch");
		validateUrl(repo, issueNumber, text(existing.url));
		if (existing.title !== `#${issueNumber}`) return {
			number: issueNumber,
			thread: existing,
			existing: true
		};
	}
	const row = record(await gitChannel.request(target.site, provider.apiRoot(issueTarget), signal));
	if (row.pull_request) throw new ChannelError("not_issue");
	if ((provider.topicNumber ? provider.topicNumber(row) : number(row.number ?? row.iid)) !== issueNumber) throw new ChannelError("source_repository_mismatch");
	const url = provider.topicUrl ? provider.topicUrl(row) : text(row.html_url ?? row.web_url);
	validateUrl(repo, issueNumber, url);
	const state = row.state === "opened" ? "open" : row.state;
	if (state !== "open" && state !== "closed") throw new ChannelError("invalid_response");
	return {
		number: issueNumber,
		thread: {
			id: existing?.id ?? `${provider.id}:${refId}`,
			channelId: provider.id,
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
	let remoteUrl;
	let repo;
	try {
		if (!project?.enabled) throw new ChannelError(project ? "project_disabled" : "unknown_project");
		const repos = await db.repository.listEnabledByProject(projectId);
		let matched;
		for (const candidate of repos) {
			if (!candidate.remoteUrl) continue;
			try {
				matched = {
					repo: await repositoryFor(candidate.remoteUrl),
					remoteUrl: candidate.remoteUrl
				};
				break;
			} catch {
				continue;
			}
		}
		if (!matched) throw new ChannelError("unknown_repository");
		repo = matched.repo;
		remoteUrl = matched.remoteUrl;
		if (!(await db.channel.findById(repo.provider.id))?.enabled) throw new ChannelError("channel_disabled");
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
	const repos = await models.repository.listEnabledByProject(projectId);
	if (!project?.enabled || !repos.some((repo) => repo.remoteUrl === batch.remoteUrl)) throw new Error("项目已停用或仓库已更改，请重新核实");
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
		const { projectId, title, threadIds, description, issueRefs: refs = [], repositoryIds, deliveryMode = "code" } = input;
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
			const created = await db.ticket.withThreads(async (models) => {
				await validate(models, projectId, batch);
				const enabledRepos = await models.repository.listEnabledByProject(projectId);
				let effectiveRepoIds = repositoryIds?.length ? [...new Set(repositoryIds)] : void 0;
				if (effectiveRepoIds?.length) {
					const validIds = new Set((await models.repository.listByProject(projectId)).map((repo) => repo.id));
					const unknown = effectiveRepoIds.filter((id) => !validIds.has(id));
					if (unknown.length) throw new Error(`仓库不属于该项目：${unknown.join(", ")}`);
				} else if (enabledRepos.length === 1) effectiveRepoIds = [enabledRepos[0].id];
				else if (enabledRepos.length > 1) throw new Error("该项目绑定了多个仓库，创建工单时必须显式传入 repositoryIds 指定目标仓库");
				await registerMissingThreads(threadIds, input.inferred ?? "off", models.thread);
				const ids = [...threadIds, ...batch.issues.map((issue) => issue.thread.id)];
				const ticket = await models.ticket.createWithThreads(projectId, title, ids, description, input.mainAgentId ?? sourceThread?.mainAgentId ?? null, effectiveRepoIds, deliveryMode);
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
			if ("id" in created) await ticketMedia.ingestFromTriggers(created.id, threadIds).catch(() => void 0);
			return created;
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
	description: "为已有工单挂载话题或 Issue（统一写入 TicketThread）：默认 followed 作为跟进订阅，传 relation=context 作为仅参考上下文；提供 triggerId 时把该触发交给这张票判断。",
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
			description: "默认 followed：作为该票的跟进订阅，参与归属判断与授权；context 仅上下文挂载：只作背景参考，不授予跟进所有权、不恢复已结束票、不作为授权。"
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
		if (relation === "context" && trigger) throw new Error("仅上下文挂载不能接收或接手触发");
		if (trigger) {
			if (thread && trigger.threadId !== thread.id) throw new Error("触发不属于指定话题");
			thread = await db.thread.findById(trigger.threadId);
			if (!thread) throw new Error("话题不存在");
		}
		if (relation !== "context" && thread?.kind === "chat" && (isChatChannelId(thread.channelId) || isBotChannelId(thread.channelId))) {
			const admission = await latestTriggerStrength([thread.id]);
			if (admission) {
				const latestTrigger = await db.trigger.findById(admission.triggerId);
				if (Boolean(latestTrigger?.mentioned) && admission.strength !== "explicit" && admission.strength !== "self") {
					if (!await hasTicketApprovalGrant(thread.channelId, {
						projectId: ticket.projectId,
						triggerId: admission.triggerId,
						threadId: thread.id
					})) {
						if ((latestTrigger ? await resolveChatTriggerAuthority(latestTrigger, thread) : null)?.canPropose) throw new Error(`触发 ${refs.short("tr", admission.triggerId)} 的发送者为普通成员，将群聊话题挂载到工单需先经管理员批准：请先调用 ask_user（附 triggerId 与 approval）发起确认。`);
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
	description: "解除工单与话题（含 followed 与 context）或 Issue 的关联，不删除或关闭 Issue，不能解除触发来源。",
	parameters: {
		ticketId: {
			type: "string",
			required: true,
			description: "要摘掉关联的票。"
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
// src/ai/orchestrator/tools/ticket.ts
const WORKFLOW_VALUES = ["query"];
const DELIVERY_MODES = ["code", "task"];
async function resolveProjectRepositories(projectId, requested) {
	let repos = await db.repository.listByProject(projectId);
	let enabled = repos.filter((repo) => repo.enabled === 1);
	if (!enabled.length) {
		await repository.ensureDefaultWorkspace(projectId);
		repos = await db.repository.listByProject(projectId);
		enabled = repos.filter((repo) => repo.enabled === 1);
	}
	const uniqueRequested = requested ? [...new Set(requested.map((id) => id.trim()).filter(Boolean))] : [];
	if (uniqueRequested.length) {
		const byId = new Map(repos.map((repo) => [repo.id, repo]));
		const bySlug = new Map(repos.map((repo) => [repo.slug, repo]));
		const resolved = [];
		const seen = /* @__PURE__ */ new Set();
		for (const ref of uniqueRequested) {
			const repo = byId.get(ref) ?? bySlug.get(ref);
			if (!repo) throw new Error(`仓库 "${ref}" 不属于目标项目或不存在`);
			if (!repo.enabled) throw new Error(`仓库 "${repo.slug}" 已停用，不能参与派单`);
			if (!seen.has(repo.id)) {
				seen.add(repo.id);
				resolved.push(repo);
			}
		}
		return {
			ids: resolved.map((repo) => repo.id),
			slugs: resolved.map((repo) => repo.slug)
		};
	}
	if (enabled.length === 1) return {
		ids: [enabled[0].id],
		slugs: [enabled[0].slug]
	};
	throw new Error(`目标项目绑定了多个已启用仓库（${enabled.map((repo) => repo.slug).join(", ")}），请显式传入 repositoryIds 指定本次参与的仓库（1..N 个），禁止隐式全仓挂载。`);
}
async function validateDependsOn(dependsOn, selfId) {
	if (!dependsOn?.length) return [];
	const unique = [...new Set(dependsOn.map((id) => id.trim()).filter(Boolean))];
	for (const depId of unique) {
		if (selfId && depId === selfId) throw new Error("工单不能依赖自己");
		if (!await db.ticket.findById(depId)) throw new Error(`前置依赖工单 "${depId}" 不存在`);
	}
	return unique;
}
const dispatch_ticket = defineTool({
	name: "dispatch_ticket",
	description: "主编排统一一步派单入口，支持三种模式：1) 新建工单并绑定目标仓库、交付模式（code 代码交付 / task 非代码执行，覆盖 OPS/运维/调研/整理/评审）与前置依赖并唤醒项目编排（传 projectId + title + threadIds，多仓项目必须显式传 repositoryIds）；2) 补充派发或提醒已有工单（传 ticketId + 可选 message/repositoryIds/dependsOn）；3) 路由只读查询工作流不建工单（传 workflow=query + projectId + message/description）。",
	parameters: {
		ticketId: {
			type: "string",
			description: "补充派发或提醒已有工单时传此项；新建工单或路由 workflow 时不传。"
		},
		workflow: {
			type: "string",
			enum: [...WORKFLOW_VALUES],
			description: "严格只读查询工作流（不建工单，允许有 canReadRepo 权限的普通成员查代码/issue/PR/排障答疑）。所有有执行过程或产出的任务（含 OPS/调研/triage/review/simplify）一律建 task 工单。"
		},
		deliveryMode: {
			type: "string",
			enum: [...DELIVERY_MODES],
			description: "新建工单时的交付模式：code（默认，代码修改交付，需人工审 Diff/PR 合入）或 task（非代码执行，覆盖 OPS/运维/排障/调研/整理/评审，交付后自动 done 并回收工作树，不走代码合入）。"
		},
		projectId: {
			type: "string",
			description: "目标已启用项目 ID（p: 短 ID 或完整 ID）。新建工单或路由 workflow 时必填；归属不明确时先向用户确认。"
		},
		repositoryIds: {
			type: "array",
			items: { type: "string" },
			description: "参与本工单的仓库 ID 或 slug 列表（须属于目标项目且已启用）。单仓项目可省略自动绑定；多仓项目新建工单时必填，禁止隐式全仓挂载。"
		},
		title: {
			type: "string",
			description: "新建工单时必填：一句话说清目标，用发起方语言，不附实现方案。workflow 时可选作一行摘要。"
		},
		description: {
			type: "string",
			description: "目标、约束、分诊结论与已确认取舍，不写实现方案。workflow 时可代替 message。"
		},
		message: {
			type: "string",
			description: "附带给项目编排的场景说明或工作流说明（只写事实、目标与约束，不写实现方案）。"
		},
		threadIds: {
			type: "array",
			items: { type: "string" },
			description: "来源话题 ID 列表（th: 短 ID 或完整 ID）；新建工单时必填且至少一条，最早那条为触发来源。"
		},
		threadId: {
			type: "string",
			description: "单条来源话题 ID 的便捷参数（新建工单可与 threadIds 二选一，workflow 可选）。"
		},
		triggerId: {
			type: "string",
			description: "引起本次派单的触发 ID（tr: 短 ID）。省略时按来源话题最新触发判准入强度。"
		},
		issueRefs: issueRefs$1,
		dependsOn: {
			type: "array",
			items: { type: "string" },
			description: "可选前置依赖工单号列表（depends）；依赖单未结束前本单将排队等待。"
		},
		authorizedBy: {
			type: "string",
			description: "管理员口头明确要求开工时的真实登录名或渠道用户名；非 explicit 且 inferred 非 auto 时用于校验管理员授权。"
		}
	},
	output: {
		schema: {
			type: "string",
			description: "单步派单回执（新建票号、绑定仓库、项目编排邮件短 ID 与 Issue 校验明细）。"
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
		const workflow = args.workflow;
		if (workflow) {
			if (args.ticketId?.trim()) throw new Error("指定 workflow 时不传 ticketId（工作流不创建或指向研发交付票）");
			if (!args.projectId?.trim()) throw new Error("路由项目工作流必须提供 projectId");
			const body = (args.message ?? args.description ?? "").trim();
			if (!body) throw new Error("路由项目工作流必须提供 message 或 description");
			const project = await db.project.findById(refs.resolve("p", args.projectId.trim()));
			if (!project || project.isDefault) throw new Error("项目不存在");
			if (!project.enabled) throw new Error("项目未启用，不能路由工作流");
			const rawThreadId = args.threadId?.trim() || args.threadIds?.[0]?.trim();
			const threadId = rawThreadId ? refs.resolve("th", rawThreadId) : void 0;
			const triggerId = args.triggerId?.trim() ? refs.resolve("tr", args.triggerId.trim()) : void 0;
			const trigger = triggerId ? await db.trigger.findById(triggerId) : void 0;
			if (triggerId && !trigger) throw new Error("触发不存在");
			const resolvedThreadId = threadId ?? trigger?.threadId;
			const thread = resolvedThreadId ? await db.thread.findById(resolvedThreadId) : void 0;
			if (threadId && !thread) throw new Error("话题不存在");
			if (trigger && threadId && trigger.threadId !== threadId) throw new Error("触发不属于指定话题");
			if (thread) await requireMeshProject([thread.id], project.id);
			const isReadOnlyQuery = workflow === "query";
			let consumeChatApproval = null;
			if (trigger || thread) {
				const admission = await latestTriggerStrength(thread ? [thread.id] : [], trigger?.id);
				if (admission) {
					const source = refs.short("tr", admission.triggerId);
					const admittedTrigger = await db.trigger.findById(admission.triggerId);
					const admittedThread = admittedTrigger ? await db.thread.findById(admittedTrigger.threadId) : thread;
					if (admittedThread?.kind === "chat" && (isChatChannelId(admittedThread.channelId) || isBotChannelId(admittedThread.channelId))) {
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
									if ((admittedTrigger ? await resolveChatTriggerAuthority(admittedTrigger, admittedThread) : null)?.canPropose) throw new Error(`触发 ${source} 的发送者为普通成员，执行该工作流需管理员批准：请先调用 ask_user（带上 triggerId: "${source}" 与 approval: { title, projectId: "${refs.short("p", project.id)}", summary }）发起确认，待管理员批准后再派发。若只是只读查代码或查 issue/PR，请改传 workflow: "query"。`);
									throw new Error(`触发 ${source} 的发送者不是管理员，没有派活与路由写工作流权限：只能正常聊天或礼貌婉拒。`);
								}
								consumeChatApproval = {
									channelId: admittedThread.channelId,
									triggerId: admission.triggerId,
									threadId: admittedThread.id
								};
							}
						} else if (admission.strength !== "self") {
							if (await resolveEffectiveTicketPolicy(admittedThread.channelId, admittedThread.id, (id) => isBotChannelId(id) ? bot.loadConfig(id) : chat.loadConfig(id)) === "require_approval") {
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
					} else if (!ticketAllowed(admission.strength, (await setting.load()).inferred)) throw new Error(`触发 ${source} 没有 @ bot，只是 inferred 候选，当前 inferred 模式不是 auto：只能做分诊记录，不能路由给项目编排执行。`);
				}
			}
			const messageBody = isReadOnlyQuery ? `[只读查询模式：严格只读，禁止建票、禁止调用 dispatch_worker/send、禁止修改本地文件或远端 issue/PR 状态，禁止读取或输出任何凭据/密钥/.env 及他人私聊；查清后请通过 send_channel（purpose: "answer"）答复原触发]\n\n${body}` : body;
			const row = await db.inbox.enqueue({
				type: "manager",
				projectId: project.id,
				mainAgentId: identity.mainAgentId ?? thread?.mainAgentId ?? null,
				origin: "orchestrator",
				kind: "notice",
				title: `[workflow:${workflow}] ${args.title?.trim() || thread?.title || "项目工作流"}`,
				message: messageBody,
				threadId: thread?.id ?? null,
				triggerId: trigger?.id ?? null
			});
			if (consumeChatApproval) await consumeTicketApprovalGrant(consumeChatApproval.channelId, {
				projectId: project.id,
				triggerId: consumeChatApproval.triggerId,
				threadId: consumeChatApproval.threadId
			});
			return `queued ${workflow} → manager · project=${refs.short("p", project.id)} · ${refs.short("i", row.id)}`;
		}
		if (args.ticketId?.trim()) {
			const ticket = await db.ticket.requireOpen(args.ticketId.trim());
			const decision = await authorization.recheck(ticket.id);
			if (!decision.allowed) throw new Error(authorizationDenialMessage(ticket.id, decision.reason));
			if (args.repositoryIds?.length) {
				const resolvedRepos = await resolveProjectRepositories(ticket.projectId, args.repositoryIds);
				await db.ticketRepository.attachMany(ticket.id, resolvedRepos.ids);
			}
			const uniqueDepends = await validateDependsOn(args.dependsOn, ticket.id);
			if (uniqueDepends.length) {
				const now = (/* @__PURE__ */ new Date()).toISOString();
				for (const depId of uniqueDepends) await db.ticketLink.link(ticket.id, depId, "depends", now);
			}
			const row = await worker$1.notifyDispatch(ticket.id, {
				origin: "orchestrator",
				message: args.message ?? args.description
			});
			return `queued ${ticket.id} → manager · ${refs.short("i", row.id)}`;
		}
		const title = args.title?.trim();
		const rawThreadIds = args.threadIds?.length ? args.threadIds : args.threadId?.trim() ? [args.threadId.trim()] : [];
		if (!args.projectId?.trim()) throw new Error("新建并派发工单必须提供 projectId（已有工单请传 ticketId）");
		if (!title) throw new Error("新建并派发工单必须提供 title");
		if (!rawThreadIds.length) throw new Error("新建并派发工单必须提供至少一条来源话题 threadIds");
		const { projectId, threadIds, triggerId } = resolveSources(refs, {
			projectId: args.projectId.trim(),
			threadIds: rawThreadIds,
			triggerId: args.triggerId?.trim() || void 0
		});
		const project = await db.project.findById(projectId);
		if (!project || project.isDefault) throw new Error("项目不存在");
		if (!project.enabled) throw new Error("项目未启用，不能派单");
		const selectedRepos = await resolveProjectRepositories(projectId, args.repositoryIds);
		const uniqueDepends = await validateDependsOn(args.dependsOn);
		const settings = await setting.load();
		const admission = await latestTriggerStrength(threadIds, triggerId);
		const trigger = admission ? await db.trigger.findById(admission.triggerId) : void 0;
		if (triggerId !== void 0 && (!trigger || trigger.id !== triggerId || !threadIds.includes(trigger.threadId))) throw new Error("触发不存在或不属于指定来源话题");
		requireMeshSource(threadIds, trigger?.threadId);
		await requireMeshProject(threadIds, projectId);
		const thread = trigger ? await db.thread.findById(trigger.threadId) : threadIds[0] ? await db.thread.findById(threadIds[0]) : void 0;
		const needsAuthorization = Boolean(admission) && ticketAuthorizationRequired(admission.strength, settings.inferred);
		const isChatThread = Boolean(thread?.kind === "chat" && (isChatChannelId(thread.channelId) || isBotChannelId(thread.channelId)));
		const authorized = needsAuthorization && args.authorizedBy !== void 0 ? await isChannelAdministrator(trigger?.channelId ?? thread?.channelId ?? "", args.authorizedBy) : false;
		if (!isChatThread && needsAuthorization && args.authorizedBy !== void 0 && !authorized) throw new Error(`authorizedBy "${args.authorizedBy}" 不是管理员，不能作为开工授权。请让人在 issue 上 @ bot 一次，或先把该身份加入管理员名单。`);
		let approvalChannel;
		let approvalGrant;
		if (admission) {
			const source = refs.short("tr", admission.triggerId);
			if (thread?.kind === "chat" && (isChatChannelId(thread.channelId) || isBotChannelId(thread.channelId))) {
				if (Boolean(trigger?.mentioned) && admission.strength !== "self") {
					if (admission.strength !== "explicit" && !authorized) {
						approvalGrant = await findTicketApprovalGrant(thread.channelId, {
							projectId,
							triggerId: admission.triggerId,
							threadId: thread.id,
							threadIds
						});
						if (!approvalGrant) {
							if ((trigger ? await resolveChatTriggerAuthority(trigger, thread) : null)?.canPropose) throw new Error(`触发 ${source} 的发送者为普通成员，需管理员批准后才能建单派活。请先调用 ask_user（带上 triggerId: "${source}" 与 approval: { title, projectId, summary }）发起审批确认，待管理员批准后再调用 dispatch_ticket。`);
							throw new Error(`触发 ${source} 的发送者不是管理员且当前权限档位不允许发起建单提案：只能正常聊天或礼貌婉拒，不得派单，也不要发起建单审批卡片。如需干活，请提示由管理员亲自 @ 发起。`);
						}
					}
				} else if (admission.strength !== "self") {
					if (await resolveEffectiveTicketPolicy(thread.channelId, thread.id, (id) => isBotChannelId(id) ? bot.loadConfig(id) : chat.loadConfig(id)) === "require_approval" && !authorized) {
						approvalGrant = await findTicketApprovalGrant(thread.channelId, {
							projectId,
							triggerId: admission.triggerId,
							threadId: thread.id,
							threadIds
						});
						if (!approvalGrant) throw new Error(`触发 ${source} 来自群聊被动监听（inferred），当前建单策略为 require_approval，未经人工确认不能直接派单。请先调用 ask_user（带上 triggerId: "${source}" 与 approval: { title, projectId, summary }）发起建单确认，待收到批准回复后再调用 dispatch_ticket。`);
					}
				}
				approvalChannel = thread.channelId;
			} else if (!ticketAllowed(admission.strength, settings.inferred, authorized)) throw new Error(`触发 ${source} 没有 @ bot，只是 inferred 候选，当前 inferred 模式不是 auto：只能做分诊记录，不能派单。要开工请让人 @ bot 一次，或由管理员在会话里明确要求开工并传入 authorizedBy；也可以在设置里把 inferred 改成 auto。你自己开的 issue 强度是 self，不走这条限制。`);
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
		const deliveryMode = args.deliveryMode === "task" ? "task" : "code";
		const result = await ticketIssues.create({
			projectId,
			title,
			threadIds,
			description: args.description,
			issueRefs: args.issueRefs,
			inferred: settings.inferred,
			authorization: prepared,
			mainAgentId: identity.mainAgentId,
			repositoryIds: selectedRepos.ids,
			deliveryMode
		});
		if (!("id" in result)) return formatTicketCreated(refs, result);
		const now = (/* @__PURE__ */ new Date()).toISOString();
		if (uniqueDepends.length) for (const depId of uniqueDepends) await db.ticketLink.link(result.id, depId, "depends", now);
		const createdFrom = trigger?.id ?? admission?.triggerId;
		if (createdFrom) await triggerRouting.recordTicket(createdFrom, result.id, now);
		if (approvalChannel && trigger) await consumeTicketApprovalGrant(approvalChannel, {
			projectId,
			triggerId: trigger.id,
			threadId: trigger.threadId,
			threadIds
		});
		const dispatchRow = await worker$1.notifyDispatch(result.id, {
			origin: "orchestrator",
			message: args.message
		});
		notifyFeishuTicketCreated(result.id, { ...approvalGrant?.cardMessageId ? { fromApprovalMessageId: approvalGrant.cardMessageId } : {} }).catch(() => void 0);
		return formatTicketCreated(refs, {
			...result,
			repositories: selectedRepos.slugs,
			dependsOn: uniqueDepends,
			dispatched: refs.short("i", dispatchRow.id),
			warning: issueWarning(result.issueRefs, title, args.description, trigger?.text)
		});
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
		if (identity.role !== "orchestrator") throw new Error("仅主编排可通知项目");
		const ticket = await db.ticket.findById(args.ticketId);
		if (!ticket) throw new Error("工单不存在");
		const refs = await references.load(identity);
		const row = await db.inbox.enqueue({
			type: "manager",
			projectId: ticket.projectId,
			mainAgentId: ticket.mainAgentId ?? identity.mainAgentId ?? null,
			origin: "orchestrator",
			kind: "notice",
			ticketId: ticket.id,
			message: args.text
		});
		return `queued ${ticket.id} → manager · ${refs.short("i", row.id)}`;
	}
});
const list_ticket = defineTool({
	name: "list_ticket",
	description: "列全部任务，可跨项目筛选（含各工单绑定仓库与交付摘要）。判重、找某张票的现状都靠它。",
	parameters: {
		status: {
			type: "string",
			enum: [
				"queued",
				"running",
				"ready",
				"done",
				"cancelled"
			],
			description: "只看某个状态；省略表示不含已终态（done / cancelled）的票。"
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
		const ticketRepos = await db.ticketRepository.listWithRepositoryByTickets(tickets.map((ticket) => ticket.id));
		const reposByTicket = /* @__PURE__ */ new Map();
		for (const item of ticketRepos) {
			const list = reposByTicket.get(item.ticketId);
			if (list) list.push(item);
			else reposByTicket.set(item.ticketId, [item]);
		}
		const rows = await Promise.all(tickets.map(async (ticket) => ({
			...ticket,
			repositories: reposByTicket.get(ticket.id) ?? [],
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
		inbox_read,
		inbox_list,
		inbox_kill,
		ask_user,
		get_chat_observer,
		update_chat_observer,
		request_group_preset_change,
		memory_list,
		memory_upsert,
		memory_delete,
		list_projects,
		create_project,
		request_add_repository,
		update_project_repository,
		list_ticket,
		dispatch_ticket,
		note_ticket,
		triage_thread,
		attach_thread_to_ticket,
		unlink_thread
	],
	plugins: [
		agentInstructions,
		compaction,
		commandGoal,
		progressUpdates,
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
	description: "把需要后台主编排（orchestrator）处理的用户反馈、旁听提案、排查请求、通知、请示或跨项目协调事项异步写入同主代理主编排的内部收件箱。主编排是后台角色，不是 Chief/admin/main 等任何聊天机器人，也不是渠道 target；转交主编排只能用本工具，不得用 send_channel(notice) 发给聊天机器人。普通聊天、寒暄、简单问答、查工单进度和无权限越权婉拒直接回复，不转交。",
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
		if (trigger && !trigger.human) throw new Error("delegate_to_orchestrator 仅支持转交人类的用户反馈或请求；Chief 等聊天机器人成员的消息不是用户委托，也不是主编排回执，请按普通渠道聊天处理。");
		const rawThreadId = args.threadId?.trim();
		const threadId = (rawThreadId ? refs.resolve("th", rawThreadId) : "") || trigger?.threadId || null;
		const thread = threadId ? await db.thread.findById(threadId) : null;
		if (trigger && thread?.kind === "chat" && (isChatChannelId(thread.channelId) || isBotChannelId(thread.channelId)) && Boolean(trigger.mentioned)) {
			const authority = await resolveChatTriggerAuthority(trigger, thread);
			if (authority && !authority.canReadRepo && !authority.canPropose && !authority.canDispatch) throw new Error(`触发 ${trigger.id} 的发送者当前权限档位为仅聊天（canReadRepo=false, canPropose=false），不得委派后台查仓库或建单：请直接自然回复或婉拒。`);
		}
		const mainAgentId = identity.mainAgentId ?? thread?.mainAgentId ?? "default";
		const title = args.summary.trim();
		const body = args.details.trim();
		if (!title || !body) throw new Error("summary 和 details 不能为空");
		const rawProjectId = args.projectId?.trim();
		const projectId = (rawProjectId ? refs.resolve("p", rawProjectId) : "") || thread?.projectId || null;
		const message = `[前台委派] ${title}\n\n${body}`;
		const existingPending = (await db.inbox.listScoped({
			type: "orchestrator",
			mainAgentId
		})).find((item) => item.origin === "reception" && item.triggerId === (trigger?.id ?? null) && item.title === title && item.message === message);
		const row = existingPending ?? await db.inbox.enqueue({
			id: `supermesh:delegate:${randomUUID()}`,
			type: "orchestrator",
			origin: "reception",
			kind: trigger ? "trigger" : "notice",
			mainAgentId,
			projectId,
			ticketId: args.ticketId?.trim() || null,
			triggerId: trigger?.id ?? null,
			threadId,
			title,
			message
		});
		const triggerDeliver = () => inbox.deliver().catch(() => void 0);
		if (singlet.busy("inbox:delivery")) triggerDeliver().then(() => triggerDeliver());
		else triggerDeliver();
		return JSON.stringify({
			id: row.id,
			target: "orchestrator",
			mainAgentId,
			status: row.status === "pending" ? "queued" : row.status,
			...existingPending ? { deduplicated: true } : {}
		});
	}
});
// src/ai/index.ts
const agents = {
	reception: definePreset({
		id: "reception",
		name: "前台接待",
		instruction: composePrompt("reception"),
		order: 3,
		tools: [
			read_channel,
			send_channel,
			react_channel,
			answer,
			inbox_read,
			inbox_list,
			inbox_kill,
			ask_user,
			delegate_to_orchestrator,
			list_ticket,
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
	}),
	manager,
	orchestrator
};
// src/ai/presets.ts
const presets = Object.values(agents).map((definition) => definition.preset);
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
		const remote = githubResource.of(entry.remote);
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
		const target = githubResource.parse(url);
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
const reconciled = /* @__PURE__ */ new Set();
const outsiders = /* @__PURE__ */ new Set();
const CLOSED_TICKET_STATUS = /* @__PURE__ */ new Set(["done", "cancelled"]);
var BindAbort = class extends Error {
	result;
	constructor(result) {
		super("bind_aborted");
		this.result = result;
	}
};
const forge = defineService({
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
			if (!ticket || ["done", "cancelled"].includes(ticket.status)) return;
			if (!(await db.project.findById(ticket.projectId))?.enabled) return;
			const remoteRepos = (await ticketRepositories(ticket)).filter((repo) => Boolean(repo.remoteUrl));
			if (!remoteRepos.length) return;
			reconciled.add(ticket.id);
			const settled = event.type === "turn/end";
			for (const item of remoteRepos) {
				const urls = await evidenceOf(source, item.repo, item.branch ?? null, settled, true);
				if (!urls.length) continue;
				const bound = await bindChangeRequests(ticket.id, urls.map((url) => ({
					url,
					repositoryId: item.repo.id
				})), { allowTakeover: false });
				if (!bound.ok && bound.reason === "owned") getServerContext(server).logger.warn("supermesh: forge binding for %s refused: change request already owned by %s", ticket.id, bound.owner);
			}
		} catch (error) {
			getServerContext(server).logger.warn("supermesh: forge binding failed for %s: %s", source.id, error instanceof Error ? error.message : String(error));
		}
	},
	async reconcile() {
		for (const ticket of await db.ticket.listOpen()) {
			if (reconciled.has(ticket.id)) continue;
			if (ticket.status !== "running" && ticket.status !== "ready") continue;
			reconciled.add(ticket.id);
			const worker = (await db.worker.listByTicket(ticket.id)).at(-1);
			const project = await db.project.findById(ticket.projectId);
			if (!worker || !project?.enabled) continue;
			const repos = (await ticketRepositories(ticket)).filter((item) => Boolean(item.repo.remoteUrl));
			if (!repos.length) continue;
			const source = await session.instance(worker.id);
			if (!source) continue;
			try {
				for (const item of repos) {
					const urls = await evidenceOf(source, item.repo, item.branch ?? null, true, false);
					if (urls.length) await bindChangeRequests(ticket.id, urls.map((url) => ({
						url,
						repositoryId: item.repo.id
					})), { allowTakeover: false });
				}
			} catch (error) {
				getServerContext(server).logger.warn("supermesh: forge backfill failed for %s: %s", ticket.id, error instanceof Error ? error.message : String(error));
			}
		}
	},
	async bind(ticketId, url, repositoryId) {
		return bindChangeRequests(ticketId, [{
			url,
			repositoryId
		}], { allowTakeover: true });
	},
	async bindMany(ticketId, entries) {
		return bindChangeRequests(ticketId, entries, { allowTakeover: true });
	}
});
function ownedChangeRequestUrls(entries, repository) {
	return entries.filter((entry) => entry.origin === "created" || entry.origin === "discovered").map((entry) => entry.url).filter((url) => repository !== null && githubRepositoryOf(url) === repository);
}
async function ticketRepositories(ticket) {
	const attached = await db.ticketRepository.listWithRepositoryByTicket(ticket.id);
	if (attached.length) return (await Promise.all(attached.map(async (row) => {
		const repo = await db.repository.findById(row.repositoryId);
		return repo ? {
			repo,
			branch: row.branch,
			prUrl: row.prUrl,
			remoteUrl: repo.remoteUrl
		} : void 0;
	}))).filter((item) => item !== void 0);
	return (await db.repository.listEnabledByProject(ticket.projectId)).map((repo) => ({
		repo,
		branch: null,
		prUrl: null,
		remoteUrl: repo.remoteUrl
	}));
}
async function candidateRepositories(ticket, repositoryId) {
	const projectRepos = await db.repository.listByProject(ticket.projectId);
	if (repositoryId) return projectRepos.filter((repo) => repo.id === repositoryId);
	const attached = await db.ticketRepository.listByTicket(ticket.id);
	const attachedIds = new Set(attached.map((item) => item.repositoryId));
	return [...projectRepos.filter((repo) => attachedIds.has(repo.id)), ...projectRepos.filter((repo) => !attachedIds.has(repo.id))];
}
async function evidenceOf(source, repo, branch, settled, live) {
	const resolved = await git.resolveForRemote(repo.remoteUrl);
	if (!resolved) return [];
	const { provider, channel: gitChannel, target } = resolved;
	if (hasGitCapability(provider.capabilities, "official_forge_session")) {
		const service = getServerContext(server).forgeSession;
		const repository = target.repository;
		const evidence = settled ? githubEvidence((await session.history(source.id)).events, repository) : {
			urls: [],
			branches: [],
			forks: [],
			pushed: false
		};
		if (live && service) {
			for (const entry of evidence.branches) await service.discoverBranch(source, entry.remote, entry.branch);
			if (evidence.pushed && branch && repo.remoteUrl) await service.discoverBranch(source, repo.remoteUrl, branch);
		}
		const official = service ? ownedChangeRequestUrls(service.changeRequests(source), repository) : [];
		const urls = [.../* @__PURE__ */ new Set([...official, ...evidence.urls])];
		if (urls.length) return urls;
		if (provider.openChangeRequestsByHead) {
			for (const entry of [...evidence.branches, ...evidence.forks]) {
				const head = provider.remote(entry.remote, target.site);
				if (!head) continue;
				const owner = head.repository.split("/")[0];
				for (const url of await provider.openChangeRequestsByHead(gitChannel, repo.remoteUrl, entry.branch, void 0, owner).catch(() => [])) if (!urls.includes(url)) urls.push(url);
			}
			if (evidence.pushed && branch) {
				for (const url of await provider.openChangeRequestsByHead(gitChannel, repo.remoteUrl, branch).catch(() => [])) if (!urls.includes(url)) urls.push(url);
			}
		}
		return urls;
	}
	if (!settled) return [];
	const scope = provider.source(target);
	const { events } = await session.history(source.id);
	const evidence = shellEvidence(events);
	const urls = evidence.urls.filter((url) => changeRequestScopeOf(provider, url, target.site) === scope);
	const branches = new Set(evidence.branches.map((entry) => entry.branch));
	if (evidence.pushed && branch) branches.add(branch);
	if (provider.openChangeRequestsByHead) {
		for (const name of branches) for (const url of await provider.openChangeRequestsByHead(gitChannel, repo.remoteUrl, name)) if (!urls.includes(url)) urls.push(url);
	}
	return urls;
}
function githubRepositoryOf(url) {
	try {
		const target = githubResource.parse(url);
		return target.kind === "pull" ? target.repository : null;
	} catch {
		return null;
	}
}
function changeRequestScopeOf(provider, url, site) {
	try {
		const target = provider.parse(url, site);
		return target.kind === "pull" ? provider.source(target) : null;
	} catch {
		return null;
	}
}
async function resolveChangeRequest(repo, url) {
	const resolved = await git.resolveForRemote(repo.remoteUrl);
	if (!resolved) return null;
	const { provider, target: remoteTarget } = resolved;
	let parsed;
	try {
		parsed = provider.parse(url, remoteTarget.site);
	} catch {
		return null;
	}
	if (parsed.kind !== "pull" || provider.source(parsed) !== provider.source(remoteTarget)) return null;
	const refId = provider.threadRefId(parsed);
	return {
		url,
		repo,
		providerId: provider.id,
		refId,
		threadTitle: `${provider.changeRequestLabel} ${provider.changeRequestSymbol}${parsed.number}`,
		threadUrl: provider.url(parsed)
	};
}
async function bindChangeRequests(ticketId, entries, options) {
	const ticket = await db.ticket.findById(ticketId);
	if (!ticket || CLOSED_TICKET_STATUS.has(ticket.status)) return {
		ok: false,
		reason: "closed"
	};
	if (!(await db.project.findById(ticket.projectId))?.enabled) return {
		ok: false,
		reason: "repository"
	};
	const resolvedEntries = [];
	const seen = /* @__PURE__ */ new Set();
	for (const entry of entries) {
		const target = entry.url.trim();
		if (!target) return {
			ok: false,
			reason: "repository"
		};
		const candidates = await candidateRepositories(ticket, entry.repositoryId);
		let resolved = null;
		for (const repo of candidates) {
			resolved = await resolveChangeRequest(repo, target);
			if (resolved) break;
		}
		if (!resolved) return {
			ok: false,
			reason: "repository"
		};
		const key = `${resolved.repo.id}|${target}`;
		if (seen.has(key)) continue;
		seen.add(key);
		resolvedEntries.push(resolved);
	}
	if (!resolvedEntries.length) return { ok: true };
	try {
		await db.transaction().execute(async (trx) => {
			const current = await new Ticket(trx).findById(ticketId);
			if (!current || CLOSED_TICKET_STATUS.has(current.status)) throw new BindAbort({
				ok: false,
				reason: "closed"
			});
			const owned = new Set(await new Ticket(trx).ownedPullRequestUrls(ticketId));
			const at = now();
			for (const entry of resolvedEntries) {
				if (owned.has(entry.url)) continue;
				const ticketModel = new Ticket(trx);
				const repoModel = new TicketRepository(trx);
				const threadModel = new Thread(trx);
				const thread = await threadModel.findByRef(entry.providerId, entry.refId) ?? await threadModel.record({
					id: `${entry.providerId}:${entry.refId}`,
					channelId: entry.providerId,
					refId: entry.refId,
					kind: "pull",
					title: entry.threadTitle,
					url: entry.threadUrl,
					createdAt: at,
					updatedAt: at,
					projectId: current.projectId,
					triage: "claimed",
					triagedAt: at
				});
				const claim = await ticketModel.claimPullRequest(ticketId, thread.id, entry.url, at, { allowEndedOwner: options.allowTakeover });
				if (!claim.ok) throw new BindAbort(claim);
				let repoRow = await repoModel.find(ticketId, entry.repo.id);
				if (!repoRow) {
					await repoModel.attachMany(ticketId, [entry.repo.id], at);
					repoRow = await repoModel.find(ticketId, entry.repo.id);
				}
				const facts = await changeRequestFacts(trx, thread, entry.url);
				const sameRequest = repoRow?.prUrl === entry.url;
				const nextPrState = facts.state ?? (sameRequest ? repoRow?.prState : null) ?? "open";
				const nextCiState = facts.ciState ?? (sameRequest ? repoRow?.ciState : null) ?? null;
				await repoModel.setPullRequest(ticketId, entry.repo.id, entry.url, nextPrState, nextCiState, at);
				if (facts.state === "merged" || facts.state === "closed") await repoModel.setStatus(ticketId, entry.repo.id, facts.state, at, {
					mergeMethod: facts.mergeMethod ?? repoRow?.mergeMethod ?? null,
					mergedAt: facts.state === "merged" ? facts.mergedAt ?? at : null,
					mergeError: null
				});
				owned.add(entry.url);
			}
		});
	} catch (error) {
		if (error instanceof BindAbort) return error.result;
		throw error;
	}
	return { ok: true };
}
async function changeRequestFacts(trx, thread, url) {
	const [closedRow, links] = await Promise.all([trx.selectFrom("source_state").select("value").where("channelId", "=", thread.channelId).where("name", "=", `thread_closed:${thread.id}`).executeTakeFirst(), trx.selectFrom("ticket_repository").selectAll().where("prUrl", "=", url).orderBy("updatedAt", "desc").execute()]);
	const closed = parseClosedState(closedRow?.value);
	const settled = links.find((row) => settledStateOf(row) !== null);
	const state = closed?.outcome ?? (settled ? settledStateOf(settled) : null) ?? links.find((row) => row.prState)?.prState ?? null;
	return {
		state,
		ciState: links.find((row) => row.ciState !== null)?.ciState ?? null,
		mergedAt: state === "merged" ? closed?.outcome === "merged" ? closed.at : settled?.mergedAt ?? links.find((row) => row.mergedAt)?.mergedAt ?? null : null,
		mergeMethod: settled?.mergeMethod ?? links.find((row) => row.mergeMethod)?.mergeMethod ?? null
	};
}
function parseClosedState(value) {
	if (!value) return void 0;
	try {
		const parsed = JSON.parse(value);
		if ((parsed.outcome === "merged" || parsed.outcome === "closed") && typeof parsed.at === "string") return {
			at: parsed.at,
			outcome: parsed.outcome
		};
	} catch {}
}
function settledStateOf(row) {
	if (row.prState === "merged" || row.status === "merged") return "merged";
	if (row.prState === "closed" || row.status === "closed") return "closed";
	return null;
}
// src/ai/worker/tools/index.ts
const report = defineTool({
	name: "report",
	description: "阶段收口汇报（ready / failed / dropped）。过程进度由 DSH Timeline（timeline_tree / timeline_tasks）维护，不再用 report 上报 progress；需要上级决策走 ask。",
	parameters: {
		state: {
			type: "string",
			enum: [
				"ready",
				"failed",
				"dropped"
			],
			required: true,
			description: "ready 已自查并通过验证可供验收或合入 / failed 无法继续需人工介入 / dropped 无需继续。"
		},
		summary: {
			type: "string",
			required: true,
			description: "面向人类的简洁交付摘要（写入 Ticket.resultSummary）：用结果视角写清完成了什么、核心成果与验证结论，避免堆砌繁琐代码细节。"
		},
		deliverables: {
			...visualBlockParameterSpec,
			description: "可选可视化交付成果（用于 Web 成果页与飞书/微信/QQ 图片及 PDF 交付展示）：UI 改动优先附真实截图或前后对比图，非 UI 任务按需附关键指标对比、变更全景雷达、Mermaid 流程图或报告/PDF 产物。"
		},
		changeRequest: {
			type: "string",
			description: "单仓变更请求的真实 Web 地址（GitHub PR / GitLab MR）；票会跟踪多条（替换或拆分也逐条传入），多仓或多条 PR/MR 请用 pullRequests。不要编造。"
		},
		pullRequests: {
			type: "array",
			description: "多仓或多条 PR/MR 交付时每个远端仓对应的 PR/MR URL 列表。纯本地仓无需填写。",
			items: {
				type: "object",
				additionalProperties: false,
				properties: {
					repositoryId: {
						type: "string",
						description: "可选仓库 ID 或目录 slug，用于精确绑定到对应 TicketRepository。"
					},
					url: {
						type: "string",
						required: true,
						description: "真实的 GitHub PR / GitLab MR Web 地址。"
					}
				}
			}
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
		const summary = args.summary.trim();
		if (!summary) throw new Error("summary 不能为空");
		const ticket = await db.ticket.findById(identity.ticketId);
		if (!ticket || ["done", "cancelled"].includes(ticket.status)) throw new Error("工单已结束");
		const prEntries = [];
		if (args.changeRequest?.trim()) prEntries.push({ url: args.changeRequest.trim() });
		if (Array.isArray(args.pullRequests)) {
			for (const item of args.pullRequests) if (item?.url?.trim()) prEntries.push({
				repositoryId: item.repositoryId?.trim() || void 0,
				url: item.url.trim()
			});
		}
		if (prEntries.length) {
			const projectRepos = await db.repository.listByProject(ticket.projectId);
			if (projectRepos.length && !(await Promise.all(projectRepos.map((repo) => repository.gitAvailable(repo.id)))).some(Boolean)) throw new Error("普通目录项目不是 Git 仓库，不支持绑定 PR/MR；请直接在目录内完成交付并省略 changeRequest/pullRequests。");
			const repoById = new Map(projectRepos.map((repo) => [repo.id, repo.id]));
			const repoBySlug = new Map(projectRepos.map((repo) => [repo.slug, repo.id]));
			const seen = /* @__PURE__ */ new Set();
			const requests = [];
			for (const entry of prEntries) {
				let resolvedRepoId;
				if (entry.repositoryId) {
					resolvedRepoId = repoById.get(entry.repositoryId) ?? repoBySlug.get(entry.repositoryId);
					if (!resolvedRepoId) throw new Error(`仓库 "${entry.repositoryId}" 不属于当前工单项目`);
				}
				const dedupeKey = `${resolvedRepoId ?? ""}|${entry.url}`;
				if (seen.has(dedupeKey)) continue;
				seen.add(dedupeKey);
				requests.push({
					url: entry.url,
					repositoryId: resolvedRepoId
				});
			}
			const bound = await forge.bindMany(identity.ticketId, requests);
			if (!bound.ok) {
				const latest = await db.ticket.findById(identity.ticketId);
				if (!latest || ["done", "cancelled"].includes(latest.status)) throw new Error("工单已结束");
				if (bound.reason === "owned") throw new Error(`这个变更请求已经绑定在 ${bound.owner} 上：一个 PR 只能属于一张票，不能同时挂到两张。`);
				throw new Error("changeRequest 不是这个项目仓库的 PR/MR 地址");
			}
		}
		if (args.state === "ready") await db.ticket.setResultSummary(identity.ticketId, summary);
		await db.worker.reportProgress(worker.id, args.state, summary);
		if (args.state === "ready") {
			const project = await db.project.findById(ticket.projectId);
			const rawDeliverables = args.deliverables && typeof args.deliverables === "object" ? args.deliverables : void 0;
			if (rawDeliverables) await deliverable.save(identity.ticketId, summary, rawDeliverables, {
				workspaceDir: worker.workspaceDir ?? ticket.workspaceDir,
				title: ticket.title,
				projectName: project?.name
			}).catch(() => void 0);
		}
		return `recorded ${identity.ticketId} · ${args.state}`;
	}
});
const ask = defineTool({
	name: "ask",
	description: "问项目编排。运行中默认原地异步阻塞等待答复（可被新消息打断并传 waitAskId 续等）；传 wait=false 仅排队立即返回。",
	parameters: {
		question: {
			type: "string",
			description: "要问的问题，一句话说清卡在哪。首次提问必填；传 waitAskId 恢复等待时可省略。"
		},
		waitAskId: {
			type: "string",
			description: "恢复等待此前被中断的待答 ask（传原 ask 短 ID 或完整 ID）。"
		},
		wait: {
			type: "boolean",
			description: "是否阻塞等待答复；运行中默认 true，传 false 仅排队后立即返回。"
		},
		visual: visualBlockParameterSpec
	},
	output: {
		schema: {
			type: "string",
			description: "单行回执：答复内容、关闭原因、打断提示或已排队 ask 短 id。"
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
		let askId;
		const resumeId = args.waitAskId?.trim();
		if (resumeId) {
			const resolvedId = refs.resolve("i", resumeId);
			const existing = await db.inbox.findById(resolvedId);
			if (!existing || existing.kind !== "ask" || existing.workerId !== worker.id) throw new Error("找不到属于当前 Worker 的待答 ask");
			askId = existing.id;
		} else {
			const question = args.question?.trim();
			if (!question) throw new Error("提问必须提供 question，或传 waitAskId 恢复等待");
			const row = await db.inbox.enqueueAsk({
				type: "manager",
				projectId: ticket.projectId,
				mainAgentId: ticket.mainAgentId,
				origin: "worker",
				kind: "ask",
				ticketId: ticket.id,
				workerId: worker.id,
				message: question
			});
			if (args.visual && typeof args.visual === "object") await deliverable.saveVisualPackage(row.id, args.visual, {
				workspaceDir: worker.workspaceDir ?? ticket.workspaceDir,
				title: ticket.title,
				summary: question
			}).catch(() => void 0);
			inbox.deliver().catch(() => void 0);
			askId = row.id;
		}
		if (!(args.wait === true || args.wait !== false && (Boolean(resumeId) || Boolean(exec.toolStep)))) return `queued ask ${refs.short("i", askId)} → manager`;
		const outcome = await askWait.wait({
			askId,
			sessionId: exec.agent?.session.id ?? worker.id,
			scopeKey: askScopeKeyOf({
				role: "worker",
				workerId: worker.id
			}),
			signal: exec.signal
		});
		if (outcome.status === "answered") {
			askWait.markResolvedInProcess(askId);
			const current = await db.inbox.findById(askId);
			if (current && !current.answerRelayedAt) await db.inbox.finishAnswer(askId, (/* @__PURE__ */ new Date()).toISOString());
			return `answered ${refs.short("i", askId)} · ${outcome.answer}`;
		}
		if (outcome.status === "dismissed") return `dismissed ${refs.short("i", askId)} · ${outcome.reason}`;
		return `interrupted ${refs.short("i", askId)} · reason=${outcome.reason}${outcome.detail ? ` (${outcome.detail})` : ""} · 原提问保持待答，处理完新消息后可传 waitAskId="${refs.short("i", askId)}" 继续等待`;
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
		if (role === "worker") {
			yield await agent.ctx.effect(() => skill.installRole(agent.ctx, "worker"), "supermesh:worker-skills");
			yield await agent.ctx.effect(() => skill.installOptionalWorkerSkill(agent.ctx, "ui-demo-video", async () => {
				const identity = await session.resolve(agent.id);
				if (identity?.role !== "worker" || ctx.agents.get(agent.id) !== agent) return false;
				const [currentSettings, projectRow] = await Promise.all([setting.load(), identity.projectId ? db.project.findById(identity.projectId) : Promise.resolve(void 0)]);
				return setting.resolveUiVideoDemo(projectRow, currentSettings);
			}), "supermesh:worker-optional-ui-demo-video");
		}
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
async function restoreAgentRuntime(ctx, agent, options = {}) {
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
	if (identity) await ctx.effect(async function* () {
		yield await agent.ctx.effect(() => chatEnvironment.attach(agent, identity), "supermesh:agent-chat-environment");
	}, "supermesh:agent-chat-environment");
	const configured = await roleModel.resolveEffective(role, { mainAgentId: identity?.mainAgentId });
	if (configured) await roleModel.initialize(agent, configured).catch((error) => {
		ctx.logger.warn("supermesh: role model init failed for %s: %s", role, error instanceof Error ? error.message : String(error));
	});
	if (role === "worker") return;
	if (!options.restore && (role === "orchestrator" || role === "reception") && (!options.source || options.source === "startup" || options.source === "clear" || options.source === "compact")) await injectMainAgentMemory(agent, identity?.mainAgentId).catch((error) => {
		ctx.logger.warn("supermesh: memory injection failed for %s: %s", role, error instanceof Error ? error.message : String(error));
	});
	ctx.effect(() => agent.ctx.on("agent/status", ({ status }) => {
		if (status === "idle") inbox.notify(agent).catch((error) => ctx.logger.error(error));
	}), "supermesh:mailbox-notice");
	if (!options.restore) await inbox.notify(agent);
}
async function handleAgentCreated(ctx, agent, source) {
	await restoreAgentRuntime(ctx, agent, { source });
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
let deferredCheckedAt = 0;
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
async function activate() {
	const fiber = getServerContext(server).fiber;
	const controller = new AbortController();
	const signal = fiber?.signal ? AbortSignal.any([controller.signal, fiber.signal]) : controller.signal;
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
		if (signal.aborted) return Promise.resolve();
		let started;
		if (typeof fiber?.task === "function") try {
			started = fiber.task(action);
		} catch (error) {
			if (error instanceof CordisError && error.code === "INACTIVE_EFFECT") return Promise.resolve();
			return Promise.reject(error);
		}
		else started = Promise.resolve().then(action);
		const task = started.finally(() => pending.delete(task));
		pending.add(task);
		return task;
	}
	async function stage(name, work) {
		if (controller.signal.aborted) return;
		try {
			await work();
		} catch (error) {
			getServerContext(server).logger.warn("supermesh: runtime stage %s failed: %s", name, error instanceof Error ? error.message : String(error));
		}
	}
	try {
		stops.push(() => channel.cleanup());
		stops.push(session.start(), worktree.start(), project.start(), inbox.start(), worker$1.start());
		await scheduler.ready();
		await setting.load().catch(() => void 0);
		await session.workspace();
		await session.syncWorkers();
		if (await session.findOrchestrator()) await session.create("orchestrator", {});
		await project.sync();
		restoreShell = await shell.start();
		stops.push(await chat.start(signal));
		await bot.start(signal);
		stops.push(() => bot.stop());
		await worker$1.recover();
		await triggerRouting.reconcileClosed();
		unregister.push(scheduler.use({
			id: "supermesh:runtime",
			cron: "* * * * * *"
		}, () => track(async () => {
			if (!await processing.isPaused() && Date.now() - deferredCheckedAt >= 1e4) {
				deferredCheckedAt = Date.now();
				await stage("courier", () => courier.resumeDeferred());
			}
			await stage("rescue", () => worker$1.rescue());
			await stage("background", () => worker$1.reconcileBackground());
			await stage("retries", () => worker$1.reconcileRetries());
			await stage("answers", () => inbox.deliverAnswers());
			await stage("delivery", () => inbox.deliver());
			await stage("reconcile", () => worker$1.reconcile());
			await stage("recovery", () => worker$1.recoverDeferred());
			await stage("forge", () => forge.reconcile());
			const active = getServerContext(server).agents.list();
			await stage("environment", async () => {
				const entries = (await Promise.all(active.map(async (agent) => {
					const identity = await session.resolve(agent.id);
					return identity ? {
						agent,
						identity
					} : void 0;
				}))).filter((entry) => entry !== void 0);
				await chatEnvironment.reconcile(entries);
			});
		})));
		unregister.push(scheduler.use({
			id: "supermesh:projects",
			cron: "*/5 * * * * *"
		}, () => track(async () => {
			await project.sync();
			await shell.refresh();
		})));
		unregister.push(scheduler.use({
			id: "supermesh:git:collect",
			cron: "*/10 * * * * *"
		}, () => track(async () => {
			const configured = (await setting.load()).collectIntervalSeconds;
			let synced = false;
			const failures = (await git.harvestDue(configured, signal, { beforeHarvest: async () => {
				if (synced) return;
				synced = true;
				await project.sync();
			} })).flatMap((entry) => entry.outcomes).filter((result) => !result.ok);
			if (failures.length) throw new Error(failures.map((result) => result.reason ?? "channel_operation_failed").join(", "));
		})));
		unregister.push(scheduler.use({
			id: "supermesh:git:flush",
			cron: "*/10 * * * * *"
		}, () => track(async () => {
			const failures = (await git.flushAll(signal)).filter((result) => !result.ok);
			if (failures.length) throw new Error(failures.map((result) => result.reason ?? "channel_operation_failed").join(", "));
		})));
		unregister.push(scheduler.use({
			id: "supermesh:chat:flush",
			cron: "*/5 * * * * *"
		}, () => track(async () => {
			await chat.tickPassiveAll();
			await syncRunningFeishuProgressCards().catch(() => void 0);
			const flushed = [...await chat.flushAll(signal), ...await bot.flushAll(signal)];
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
	"connection:authentication",
	"webServer",
	"workingDirectory",
	"worktrees",
	"forgeSession",
	"shellEnv",
	"tools",
	"timeline"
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
	await ctx.effect(async function* () {
		yield server(ctx, { admit: (event) => ctx.connection.admit({ headers: event.req.headers }) });
		yield auxiliary.install(ctx);
		yield await skill.install(ctx);
		for (const agent of existing) if (ctx.agents.get(agent.id) === agent) await restoreAgentRuntime(ctx, agent, { restore: true });
		yield await runtime.start();
	}, "supermesh:runtime");
}
export { apply, inject };
