import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { basename, delimiter, dirname, extname, isAbsolute, join, relative, resolve, sep } from "node:path";
import process from "node:process";
import { createHash, randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { NodeSqliteDialect } from "@fileshed/kysely-node-sqlite";
import { Kysely, sql } from "kysely";
import { Migrator } from "kysely/migration";
import { homedir } from "node:os";
import { Model } from "kysely-model";
import { LlmAdapter, LlmError, ReasoningEffortId, ToolCallId, boundContextSummary, createUserMessage, isAgentLoopRequest, joinAssistantStreamText } from "@deepseek-ai/dsh-llm";
import { SessionId, checkSessionLog } from "@deepseek-ai/dsh-session";
import { getServerContext, getServerOptions } from "dsh-h3/utils";
import { defineWebServer } from "dsh-h3";
import { HTTPError, defineHandler, getQuery, getRouterParam, readBody } from "h3";
import { createStorage } from "unstorage";
import fs from "unstorage/drivers/fs";
import { access as access$1, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, writeFile } from "node:fs/promises";
import { agentPresetProjectionDefinition } from "@deepseek-ai/dsh-agent-preset-registry";
import { ArraySessionData } from "@deepseek-ai/dsh-session-data";
import { Session } from "@deepseek-ai/dsh-session-store";
import { WorkspaceId, realpathNormalize } from "@deepseek-ai/dsh-workspace";
import { credentialRef } from "@deepseek-ai/dsh-credentials";
import { AsyncLocalStorage } from "node:async_hooks";
import { ApiError, MemoryRefIndexStore, MsgType, QQBot, contentSanitizer, errorHandler, messageFilter, quoteRef } from "@tencent-connect/qqbot-nodejs";
import { parseRefIndices } from "@tencent-connect/qqbot-nodejs/protocol";
import { Buffer } from "node:buffer";
import { startQrConnect } from "@tencent-connect/qqbot-connector";
import { toString } from "qrcode";
import { ApiError as ApiError$1, MediaDownloader, MemoryStorage, MessageItemType, MessageType, NoContextError, WeChatBot, createLogger } from "@wechatbot/wechatbot";
import { execFile, spawn } from "node:child_process";
import { StringDecoder } from "node:string_decoder";
import { promisify, stripVTControlCharacters } from "node:util";
import { createRouteDispatcher, proxyEnvironmentForChild } from "@deepseek-ai/dsh-http-proxy";
import { fetch as fetch$1 } from "undici";
import { validateArgs } from "@deepseek-ai/dsh-tools";
// src/channel/chat/config.ts
const DEFAULT_OBSERVER_CRITERIA = {
	instructions: "",
	focusTopics: [],
	ignoreTopics: []
};
const DEFAULT_OBSERVER_CONFIG = {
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
const DEFAULT_CHAT_CONFIG = {
	directEnabled: true,
	publicGroupChatEnabled: true,
	passiveGroupEnabled: false,
	passiveIntervalSeconds: 300,
	passiveMessageCount: 20,
	passiveTicketPolicy: "require_approval",
	groupListenMode: "all",
	groups: [],
	access: {
		allowUsers: [],
		denyUsers: []
	},
	observer: {
		...DEFAULT_OBSERVER_CONFIG,
		criteria: {
			...DEFAULT_OBSERVER_CRITERIA,
			focusTopics: [],
			ignoreTopics: []
		}
	}
};
const MAX_PASSIVE_INTERVAL_SECONDS = 86400;
const MAX_PASSIVE_MESSAGE_COUNT = 1e3;
const MAX_OBSERVER_QUIET_SECONDS = 3600;
const MAX_OBSERVER_FORCE_MESSAGE_COUNT = 1e3;
const MAX_OBSERVER_FORCE_WAIT_SECONDS = 86400;
const MAX_OBSERVER_COOLDOWN_SECONDS = 86400;
const MAX_OBSERVER_HOURLY_BUDGET = 1e3;
const MAX_OBSERVER_INSTRUCTIONS_LENGTH = 2e3;
const MAX_OBSERVER_TOPICS = 50;
const MAX_OBSERVER_TOPIC_LENGTH = 100;
const MAX_USER_BINDINGS = 200;
const MAX_USER_BINDING_IDS = 200;
const MAX_ACCOUNT_NAME_LENGTH = 128;
const MAX_USER_ID_LENGTH = 256;
function normalizeNonNegativeInt(value, fallback, max) {
	if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
	const rounded = Math.trunc(value);
	if (rounded < 0) return 0;
	return Math.min(rounded, max);
}
function normalizeTicketPolicy(value, fallback) {
	if (value === "auto_create" || value === "require_approval") return value;
	return fallback;
}
function normalizeListenMode(value) {
	return value === "allowlist" ? "allowlist" : "all";
}
function normalizeUserList(value) {
	if (!Array.isArray(value)) return [];
	const seen = /* @__PURE__ */ new Map();
	for (const item of value) {
		if (typeof item !== "string") continue;
		const trimmed = item.trim();
		if (!trimmed) continue;
		const key = trimmed.toLowerCase();
		if (!seen.has(key)) seen.set(key, trimmed);
	}
	return [...seen.values()];
}
function normalizeUserBindings(value) {
	if (!Array.isArray(value)) return [];
	const byAccount = /* @__PURE__ */ new Map();
	const claimedIds = /* @__PURE__ */ new Set();
	for (const raw of value) {
		if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
		const src = raw;
		const account = typeof src.account === "string" ? src.account.trim() : "";
		if (!account || account.length > MAX_ACCOUNT_NAME_LENGTH || /[\s,]/.test(account)) continue;
		if (!Array.isArray(src.userIds)) continue;
		const accountKey = account.toLowerCase();
		let entry = byAccount.get(accountKey);
		if (!entry) {
			if (byAccount.size >= MAX_USER_BINDINGS) continue;
			entry = {
				account,
				userIds: [],
				idKeys: /* @__PURE__ */ new Set()
			};
			byAccount.set(accountKey, entry);
		}
		for (const rawId of src.userIds) {
			if (typeof rawId !== "string") continue;
			const trimmed = rawId.trim();
			if (!trimmed || trimmed.length > MAX_USER_ID_LENGTH || /[\s,]/.test(trimmed)) continue;
			const idKey = trimmed.toLowerCase();
			if (claimedIds.has(idKey) || entry.idKeys.has(idKey)) continue;
			if (entry.userIds.length >= MAX_USER_BINDING_IDS) break;
			claimedIds.add(idKey);
			entry.idKeys.add(idKey);
			entry.userIds.push(trimmed);
		}
	}
	const result = [];
	for (const entry of byAccount.values()) if (entry.userIds.length > 0) result.push({
		account: entry.account,
		userIds: entry.userIds
	});
	return result;
}
function normalizeTopicList(value) {
	if (!Array.isArray(value)) return [];
	const seen = /* @__PURE__ */ new Map();
	for (const item of value) {
		if (typeof item !== "string") continue;
		const trimmed = item.trim().slice(0, MAX_OBSERVER_TOPIC_LENGTH);
		if (!trimmed) continue;
		const key = trimmed.toLowerCase();
		if (!seen.has(key)) {
			seen.set(key, trimmed);
			if (seen.size >= MAX_OBSERVER_TOPICS) break;
		}
	}
	return [...seen.values()];
}
function normalizeInstructions(value) {
	if (typeof value !== "string") return "";
	return value.trim().slice(0, MAX_OBSERVER_INSTRUCTIONS_LENGTH);
}
function normalizeChatPersona(value) {
	if (typeof value !== "string") return void 0;
	return value.trim().slice(0, 2e3) || void 0;
}
function normalizeObserverCriteria(value) {
	if (!value || typeof value !== "object" || Array.isArray(value)) return {
		instructions: "",
		focusTopics: [],
		ignoreTopics: []
	};
	const src = value;
	return {
		instructions: normalizeInstructions(src.instructions),
		focusTopics: normalizeTopicList(src.focusTopics),
		ignoreTopics: normalizeTopicList(src.ignoreTopics)
	};
}
function normalizePartialObserverCriteria(value) {
	if (!value || typeof value !== "object" || Array.isArray(value)) return void 0;
	const src = value;
	const result = {};
	if (typeof src.instructions === "string") result.instructions = normalizeInstructions(src.instructions);
	if (Array.isArray(src.focusTopics)) result.focusTopics = normalizeTopicList(src.focusTopics);
	if (Array.isArray(src.ignoreTopics)) result.ignoreTopics = normalizeTopicList(src.ignoreTopics);
	return Object.keys(result).length > 0 ? result : void 0;
}
function normalizeObserverConfig(value) {
	if (!value || typeof value !== "object" || Array.isArray(value)) return {
		...DEFAULT_OBSERVER_CONFIG,
		criteria: {
			...DEFAULT_OBSERVER_CRITERIA,
			focusTopics: [],
			ignoreTopics: []
		}
	};
	const src = value;
	return {
		enabled: typeof src.enabled === "boolean" ? src.enabled : DEFAULT_OBSERVER_CONFIG.enabled,
		quietSeconds: normalizeNonNegativeInt(src.quietSeconds, DEFAULT_OBSERVER_CONFIG.quietSeconds, MAX_OBSERVER_QUIET_SECONDS),
		forceMessageCount: normalizeNonNegativeInt(src.forceMessageCount, DEFAULT_OBSERVER_CONFIG.forceMessageCount, MAX_OBSERVER_FORCE_MESSAGE_COUNT),
		forceWaitSeconds: normalizeNonNegativeInt(src.forceWaitSeconds, DEFAULT_OBSERVER_CONFIG.forceWaitSeconds, MAX_OBSERVER_FORCE_WAIT_SECONDS),
		cooldownSeconds: normalizeNonNegativeInt(src.cooldownSeconds, DEFAULT_OBSERVER_CONFIG.cooldownSeconds, MAX_OBSERVER_COOLDOWN_SECONDS),
		hourlyBudget: normalizeNonNegativeInt(src.hourlyBudget, DEFAULT_OBSERVER_CONFIG.hourlyBudget, MAX_OBSERVER_HOURLY_BUDGET),
		criteria: normalizeObserverCriteria(src.criteria)
	};
}
function normalizeGroups(value) {
	if (!Array.isArray(value)) return [];
	const byId = /* @__PURE__ */ new Map();
	for (const raw of value) {
		if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
		const item = raw;
		const chatId = typeof item.chatId === "string" ? item.chatId.trim() : "";
		if (!chatId) continue;
		const override = { chatId };
		if (typeof item.name === "string" && item.name.trim()) override.name = item.name.trim();
		if (typeof item.enabled === "boolean") override.enabled = item.enabled;
		if (typeof item.directEnabled === "boolean") override.directEnabled = item.directEnabled;
		if (typeof item.publicGroupChatEnabled === "boolean") override.publicGroupChatEnabled = item.publicGroupChatEnabled;
		if (typeof item.passiveGroupEnabled === "boolean") override.passiveGroupEnabled = item.passiveGroupEnabled;
		if (typeof item.passiveIntervalSeconds === "number" && Number.isFinite(item.passiveIntervalSeconds)) override.passiveIntervalSeconds = normalizeNonNegativeInt(item.passiveIntervalSeconds, DEFAULT_CHAT_CONFIG.passiveIntervalSeconds, MAX_PASSIVE_INTERVAL_SECONDS);
		if (typeof item.passiveMessageCount === "number" && Number.isFinite(item.passiveMessageCount)) override.passiveMessageCount = normalizeNonNegativeInt(item.passiveMessageCount, DEFAULT_CHAT_CONFIG.passiveMessageCount, MAX_PASSIVE_MESSAGE_COUNT);
		if (item.passiveTicketPolicy === "auto_create" || item.passiveTicketPolicy === "require_approval") override.passiveTicketPolicy = item.passiveTicketPolicy;
		if (typeof item.defaultProjectId === "string" && item.defaultProjectId.trim()) override.defaultProjectId = item.defaultProjectId.trim();
		const observerCriteria = normalizePartialObserverCriteria(item.observerCriteria);
		if (observerCriteria) override.observerCriteria = observerCriteria;
		byId.set(chatId, override);
	}
	return [...byId.values()];
}
function mergeObserverCriteria(base, override) {
	const baseInstructions = normalizeInstructions(base.instructions);
	const overrideInstructions = override?.instructions !== void 0 ? normalizeInstructions(override.instructions) : "";
	let instructions = baseInstructions;
	if (overrideInstructions) instructions = baseInstructions && baseInstructions !== overrideInstructions ? `${baseInstructions}\n${overrideInstructions}` : overrideInstructions;
	const groupFocus = normalizeTopicList(override?.focusTopics ?? []);
	const groupIgnore = normalizeTopicList(override?.ignoreTopics ?? []);
	const groupFocusKeys = new Set(groupFocus.map((item) => item.toLowerCase()));
	const groupIgnoreKeys = new Set(groupIgnore.map((item) => item.toLowerCase()));
	const mergedFocus = normalizeTopicList([...base.focusTopics.filter((item) => !groupIgnoreKeys.has(item.toLowerCase())), ...groupFocus]);
	const mergedIgnore = normalizeTopicList([...base.ignoreTopics.filter((item) => !groupFocusKeys.has(item.toLowerCase())), ...groupIgnore]);
	return {
		instructions,
		focusTopics: mergedFocus,
		ignoreTopics: mergedIgnore
	};
}
function normalizeChatConfig(raw) {
	if (raw === null || raw === void 0) return {
		...DEFAULT_CHAT_CONFIG,
		groups: [],
		access: {
			allowUsers: [],
			denyUsers: []
		},
		observer: {
			...DEFAULT_OBSERVER_CONFIG,
			criteria: {
				...DEFAULT_OBSERVER_CRITERIA,
				focusTopics: [],
				ignoreTopics: []
			}
		}
	};
	if (typeof raw !== "object" || Array.isArray(raw)) throw new TypeError("invalid_chat_config");
	const src = raw;
	const accessRaw = src.access && typeof src.access === "object" && !Array.isArray(src.access) ? src.access : {};
	const bindings = normalizeUserBindings(accessRaw.bindings);
	const chatPersona = normalizeChatPersona(src.chatPersona);
	return {
		directEnabled: typeof src.directEnabled === "boolean" ? src.directEnabled : DEFAULT_CHAT_CONFIG.directEnabled,
		publicGroupChatEnabled: typeof src.publicGroupChatEnabled === "boolean" ? src.publicGroupChatEnabled : DEFAULT_CHAT_CONFIG.publicGroupChatEnabled,
		passiveGroupEnabled: typeof src.passiveGroupEnabled === "boolean" ? src.passiveGroupEnabled : DEFAULT_CHAT_CONFIG.passiveGroupEnabled,
		passiveIntervalSeconds: normalizeNonNegativeInt(src.passiveIntervalSeconds, DEFAULT_CHAT_CONFIG.passiveIntervalSeconds, MAX_PASSIVE_INTERVAL_SECONDS),
		passiveMessageCount: normalizeNonNegativeInt(src.passiveMessageCount, DEFAULT_CHAT_CONFIG.passiveMessageCount, MAX_PASSIVE_MESSAGE_COUNT),
		passiveTicketPolicy: normalizeTicketPolicy(src.passiveTicketPolicy, DEFAULT_CHAT_CONFIG.passiveTicketPolicy),
		groupListenMode: normalizeListenMode(src.groupListenMode),
		groups: normalizeGroups(src.groups),
		access: {
			allowUsers: normalizeUserList(accessRaw.allowUsers),
			denyUsers: normalizeUserList(accessRaw.denyUsers),
			...bindings.length > 0 ? { bindings } : {}
		},
		observer: normalizeObserverConfig(src.observer),
		...chatPersona ? { chatPersona } : {},
		...typeof src.updatedAt === "string" && src.updatedAt ? { updatedAt: src.updatedAt } : {}
	};
}
function sanitizeDsBotConfig(config) {
	return {
		directEnabled: config.directEnabled,
		publicGroupChatEnabled: config.publicGroupChatEnabled,
		passiveGroupEnabled: false,
		passiveIntervalSeconds: 0,
		passiveMessageCount: 0,
		passiveTicketPolicy: "require_approval",
		groupListenMode: "all",
		groups: config.groups.map((group) => ({
			chatId: group.chatId,
			...group.name ? { name: group.name } : {},
			...group.enabled !== void 0 ? { enabled: group.enabled } : {},
			...group.defaultProjectId ? { defaultProjectId: group.defaultProjectId } : {}
		})),
		access: {
			allowUsers: [...config.access.allowUsers],
			denyUsers: [...config.access.denyUsers],
			...config.access.bindings?.length ? { bindings: config.access.bindings.map((binding) => ({
				account: binding.account,
				userIds: [...binding.userIds]
			})) } : {}
		},
		observer: {
			...DEFAULT_OBSERVER_CONFIG,
			enabled: false,
			criteria: {
				instructions: "",
				focusTopics: [],
				ignoreTopics: []
			}
		},
		...config.chatPersona ? { chatPersona: config.chatPersona } : {},
		...config.updatedAt ? { updatedAt: config.updatedAt } : {}
	};
}
function resolveGroupPolicy(config, chatId) {
	const normalizedId = chatId.trim();
	const override = config.groups.find((group) => group.chatId === normalizedId);
	const baseObserver = config.observer ?? DEFAULT_OBSERVER_CONFIG;
	return {
		directEnabled: override?.directEnabled ?? config.directEnabled,
		publicGroupChatEnabled: override?.publicGroupChatEnabled ?? config.publicGroupChatEnabled,
		passiveGroupEnabled: override?.passiveGroupEnabled ?? config.passiveGroupEnabled,
		passiveIntervalSeconds: override?.passiveIntervalSeconds ?? config.passiveIntervalSeconds,
		passiveMessageCount: override?.passiveMessageCount ?? config.passiveMessageCount,
		passiveTicketPolicy: override?.passiveTicketPolicy ?? config.passiveTicketPolicy,
		...override?.defaultProjectId ? { defaultProjectId: override.defaultProjectId } : {},
		observer: {
			...baseObserver,
			criteria: mergeObserverCriteria(baseObserver.criteria ?? DEFAULT_OBSERVER_CRITERIA, override?.observerCriteria)
		}
	};
}
function resolveBoundAccount(config, userId) {
	const normalized = userId.trim().toLowerCase();
	if (!normalized || !config.access.bindings?.length) return void 0;
	for (const binding of config.access.bindings) if (binding.userIds.some((entry) => entry.trim().toLowerCase() === normalized)) return binding.account.trim() || void 0;
}
function isMeshBotSender$1(channelId, userId) {
	return channelId === "ds-bot" && /^ds-bot:[^:\s]+:bot:/i.test(userId.trim());
}
function checkUserAccess(config, userId, administrators = [], channelId) {
	const normalized = userId.trim().toLowerCase();
	if (!normalized) return {
		allowed: false,
		denied: false,
		isAdmin: false,
		reason: "user_not_allowed"
	};
	const account = resolveBoundAccount(config, userId);
	const candidates = account ? [normalized, account.toLowerCase()] : [normalized];
	if (config.access.denyUsers.some((entry) => candidates.includes(entry.trim().toLowerCase()))) return {
		allowed: false,
		denied: true,
		isAdmin: false,
		reason: "user_denied",
		...account ? { account } : {}
	};
	if (isMeshBotSender$1(channelId, userId)) return {
		allowed: false,
		denied: false,
		isAdmin: false,
		reason: "user_not_allowed"
	};
	const inAllowList = config.access.allowUsers.some((entry) => candidates.includes(entry.trim().toLowerCase()));
	const inGlobalAdmins = administrators.some((entry) => candidates.includes(entry.trim().toLowerCase()));
	if (!inAllowList && !inGlobalAdmins) return {
		allowed: false,
		denied: false,
		isAdmin: false,
		reason: "user_not_allowed",
		...account ? { account } : {}
	};
	return {
		allowed: true,
		denied: false,
		isAdmin: true,
		...account ? { account } : {}
	};
}
function evaluateChatAccess(config, input) {
	const base = checkUserAccess(config, input.userId, input.administrators, input.channelId);
	if (base.denied) return {
		allowed: false,
		denied: true,
		role: "member",
		canDispatch: false,
		reason: "user_denied",
		...base.account ? { account: base.account } : {}
	};
	if (base.isAdmin) return {
		allowed: true,
		denied: false,
		role: "admin",
		canDispatch: true,
		...base.account ? { account: base.account } : {}
	};
	const meshBot = input.channelId === "ds-bot" && isMeshBotSender$1(input.channelId, input.userId);
	if (input.scope === "direct" ? input.channelId === "ds-bot" : input.channelId === "ds-bot" ? meshBot ? config.access.allowUsers.some((entry) => entry.trim().toLowerCase() === input.userId.trim().toLowerCase()) || (input.chatId ? resolveGroupPolicy(config, input.chatId) : config).publicGroupChatEnabled : true : (input.chatId ? resolveGroupPolicy(config, input.chatId) : config).publicGroupChatEnabled) return {
		allowed: true,
		denied: false,
		role: "member",
		canDispatch: false,
		...base.account ? { account: base.account } : {}
	};
	return {
		allowed: false,
		denied: false,
		role: "member",
		canDispatch: false,
		reason: "user_not_allowed",
		...base.account ? { account: base.account } : {}
	};
}
function isGroupListened(config, chatId) {
	const normalizedId = chatId.trim();
	if (!normalizedId) return false;
	const override = config.groups.find((group) => group.chatId === normalizedId);
	if (config.groupListenMode === "allowlist") return Boolean(override && override.enabled !== false);
	return override ? override.enabled !== false : true;
}
function extractChatScopeAndId(channelId, threadIdOrRefId) {
	const prefix = `${channelId}:`;
	const refId = threadIdOrRefId.startsWith(prefix) ? threadIdOrRefId.slice(prefix.length) : threadIdOrRefId;
	if (channelId === "feishu") {
		if (refId.startsWith("dm:")) return {
			scope: "direct",
			chatId: refId.slice(3)
		};
		const sep = refId.indexOf(":");
		return {
			scope: "group",
			chatId: sep >= 0 ? refId.slice(0, sep) : refId
		};
	}
	if (refId.startsWith("c2c:")) return {
		scope: "direct",
		chatId: refId.slice(4)
	};
	if (refId.startsWith("dm:")) return {
		scope: "direct",
		chatId: refId.slice(3)
	};
	if (refId.startsWith("group:")) return {
		scope: "group",
		chatId: refId.slice(6)
	};
	return {
		scope: "group",
		chatId: refId
	};
}
// src/channel/chat/registry.ts
const drivers = /* @__PURE__ */ new Map();
const builtinIds = [
	"feishu",
	"qq",
	"wechat",
	"ds-bot"
];
const builtinNames = new Set(builtinIds);
function registerChatDriver(driver) {
	drivers.set(driver.id, driver);
}
function getChatDriver(id) {
	return drivers.get(id);
}
function listChatDrivers() {
	return [...drivers.values()];
}
function listChatChannelIds() {
	if (drivers.size > 0) return listChatDrivers().map((driver) => driver.id);
	return [...builtinIds];
}
function isChatChannelId(value) {
	return drivers.has(value) || builtinNames.has(value);
}
function isPrivateChatChannel(id) {
	const driver = drivers.get(id);
	if (driver) return hasDriverCapability(driver.capabilities, "private_only");
	return id === "wechat";
}
function listCollaborativeChatChannelIds() {
	return listChatChannelIds().filter((id) => !isPrivateChatChannel(id));
}
function hasDriverCapability(capabilities, capability) {
	if (capabilities instanceof Set) return capabilities.has(capability);
	return capabilities.includes(capability);
}
function listDriverCapabilities(driver) {
	return [...driver.capabilities];
}
// src/channel/chat/round.ts
function formatRoundContext(round) {
	const lines = [
		"[本轮上下文]",
		`本轮起点：seq ${round.startSeq}（更早消息属于前一轮，不列入本轮公开发言）`,
		`类型：${round.mode === "ordered" ? "全员轮答" : "单独点名"}`
	];
	if (round.previousRound) lines.push(`前一轮范围：seq ${round.previousRound.from}–${round.previousRound.to}（仅作历史，不属于本轮）`);
	if (round.order.length > 0) lines.push(`应答顺序：${round.order.map((item) => `${item.name}${item.self ? "（你）" : ""}`).join(" → ")}`);
	lines.push(round.seat ? `我的席位：${round.seat.index}/${round.seat.total}` : "我的席位：单独点名，不按轮答编号");
	lines.push("本轮前序公开发言（按顺序）：");
	if (round.messages.length === 0) lines.push("（暂无）");
	else for (const [index, message] of round.messages.entries()) lines.push(`${index + 1}. [seq ${message.seq}] ${message.speaker}${message.self ? "（你）" : ""}：${message.text}`);
	return lines.join("\n");
}
// src/channel/_shared/answers.ts
const questionReplyHint = "有多个问题时，请用「关于“问题关键词”：你的回答」。";
function resolveQuestionReply(text, pending) {
	let answer = text.trim();
	let matches = pending;
	if (/^关于\s*[“"「]/u.test(answer)) {
		const match = /^关于\s*(?:“([^”]+)”|"([^"]+)"|「([^」]+)」)\s*[:：]([\s\S]+)$/u.exec(answer);
		const keyword = (match?.[1] ?? match?.[2] ?? match?.[3])?.trim().toLowerCase();
		if (!match || !keyword) return;
		matches = pending.filter((ask) => ask.message.toLowerCase().includes(keyword));
		answer = match[4].trim();
	}
	if (answer && matches.length === 1) return {
		ask: matches[0],
		answer
	};
}
/** 逐行产出回答候选，跳过围栏代码块里的内容。 */
function* answerLines(body) {
	let fenced = false;
	for (const line of body.split(/\r?\n/)) {
		if (/^\s*~{3}|^\s*```/.test(line)) {
			fenced = !fenced;
			continue;
		}
		if (fenced) continue;
		yield line;
	}
}
// src/channel/_shared/error.ts
const MAX_PLATFORM_TEXT = 300;
const SECRET_PARAM_RE = /\b(access_token|accessToken|token|secret|app_secret|appSecret|authorization)=([^&\s]+)/gi;
/** 去掉终端转义序列与控制字符；换行压成空格，其余空白随后统一收敛。 */
function stripAnsiAndControls(value) {
	let output = "";
	let index = 0;
	while (index < value.length) {
		const code = value.charCodeAt(index);
		if (code === 27) {
			index += 1;
			if (value[index] === "[") {
				index += 1;
				while (index < value.length) {
					const next = value.charCodeAt(index);
					index += 1;
					if (next >= 64 && next <= 126) break;
				}
			}
			continue;
		}
		if (code === 9 || code === 10 || code === 13) output += " ";
		else if (code >= 32 && code !== 127) output += value[index];
		index += 1;
	}
	return output;
}
/** 平台原文要落库、进面板：去掉控制字符与凭据类参数，压平空白并截断，不能把整段响应塞进原因。 */
function sanitizePlatformText(value) {
	return stripAnsiAndControls(value).replace(SECRET_PARAM_RE, "$1=***").replace(/\s+/g, " ").trim().slice(0, MAX_PLATFORM_TEXT);
}
var ChannelError = class extends Error {
	code;
	retryAfterSeconds;
	hint;
	location;
	platform;
	cause;
	/** hint 是给人看的补充说明，不参与失败分类，只随原因码一起显示。 */
	constructor(code, retryAfterSeconds, location, hint, platform, cause) {
		super(code);
		this.code = code;
		this.retryAfterSeconds = retryAfterSeconds;
		this.hint = hint;
		this.location = location;
		this.platform = platform;
		if (cause !== void 0) this.cause = cause;
	}
};
// src/channel/_shared/primitives.ts
function record$2(value) {
	if (!value || typeof value !== "object" || Array.isArray(value)) throw new ChannelError("invalid_response");
	return value;
}
function array(value) {
	if (!Array.isArray(value)) throw new ChannelError("invalid_response");
	return value;
}
function text(value) {
	if (typeof value !== "string" || !value) throw new ChannelError("invalid_response");
	return value;
}
function number(value) {
	if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) throw new ChannelError("invalid_response");
	return value;
}
function identity(value) {
	if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) return String(value);
	if (typeof value === "string" && value) return value;
	throw new ChannelError("invalid_response");
}
function timestamp(value) {
	const date = new Date(text(value));
	if (!Number.isFinite(date.getTime())) throw new ChannelError("invalid_response");
	return date.toISOString();
}
function now() {
	return (/* @__PURE__ */ new Date()).toISOString();
}
function digest(value) {
	return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}
function escapeRegex$1(value) {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
/** 游标回退 5 秒，靠确定性 id 去重，避免远程迟到的事件被漏掉（官方 cursorAt）。 */
function cursorAt(started) {
	return (/* @__PURE__ */ new Date(Date.parse(started) - 5e3)).toISOString();
}
const DSH_PLUGIN_HOME = `${process.env.DSH_HOME ?? join(homedir(), ".dsh")}/.supermesh`;
/** 代理工作区：角色会话的 cwd 与官方工作区条目都只指向这里，插件状态留在上一层。 */
const DSH_WORKSPACE_HOME = join(DSH_PLUGIN_HOME, "workspace");
// src/database/migrations.ts
/**
* 由 `pnpm run prisma:migrate` 从 `prisma/migrations` 搬运，不要手改。
*
* 一个键就是一个 Prisma 迁移目录，值是它 `migration.sql` 的全文。
*/
const migrations = {
	"20261113135519": `
    -- CreateTable
    CREATE TABLE "channel" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "name" TEXT NOT NULL,
        "enabled" BOOLEAN NOT NULL DEFAULT false,
        "host" TEXT,
        "createdAt" TEXT NOT NULL
    );

    -- CreateTable
    CREATE TABLE "channel_account" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "channelId" TEXT NOT NULL,
        "role" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "avatar" TEXT,
        "status" TEXT NOT NULL DEFAULT 'offline',
        "createdAt" TEXT NOT NULL,
        CONSTRAINT "channel_account_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "channel" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    -- CreateTable
    CREATE TABLE "ci_watch" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "channelId" TEXT NOT NULL,
        "kind" TEXT NOT NULL,
        "ref" TEXT NOT NULL,
        "fingerprint" TEXT NOT NULL,
        "revision" INTEGER NOT NULL DEFAULT 0,
        "head" TEXT,
        "updatedAt" TEXT NOT NULL,
        CONSTRAINT "ci_watch_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "channel" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    -- CreateTable
    CREATE TABLE "source_state" (
        "channelId" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "value" TEXT NOT NULL,
        "updatedAt" TEXT NOT NULL,

        PRIMARY KEY ("channelId", "name"),
        CONSTRAINT "source_state_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "channel" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    -- CreateTable
    CREATE TABLE "inbox" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "seq" BIGINT NOT NULL,
        "type" TEXT NOT NULL,
        "projectId" TEXT,
        "supervisorId" TEXT,
        "origin" TEXT NOT NULL,
        "status" TEXT NOT NULL DEFAULT 'pending',
        "kind" TEXT NOT NULL,
        "title" TEXT,
        "message" TEXT NOT NULL,
        "createdAt" TEXT NOT NULL,
        "doneAt" TEXT,
        "deliveryAttempts" INTEGER NOT NULL DEFAULT 0,
        "deliveryError" TEXT,
        "nextRetryAt" TEXT,
        "readAt" TEXT,
        "escalations" INTEGER NOT NULL DEFAULT 0,
        "lastEscalatedAt" TEXT,
        "answer" TEXT,
        "answeredBy" TEXT,
        "answeredAt" TEXT,
        "triggerId" TEXT,
        "threadId" TEXT,
        "ticketId" TEXT,
        "workerId" TEXT,
        CONSTRAINT "inbox_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "inbox_supervisorId_fkey" FOREIGN KEY ("supervisorId") REFERENCES "supervisor" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "inbox_triggerId_fkey" FOREIGN KEY ("triggerId") REFERENCES "trigger" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
        CONSTRAINT "inbox_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "thread" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
        CONSTRAINT "inbox_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "ticket" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "inbox_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "worker" ("id") ON DELETE SET NULL ON UPDATE CASCADE
    );

    -- CreateTable
    CREATE TABLE "project" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "channelId" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "workspaceId" TEXT NOT NULL,
        "directory" TEXT NOT NULL,
        "orchestratorSessionId" TEXT,
        "createdAt" TEXT NOT NULL,
        "updatedAt" TEXT NOT NULL,
        CONSTRAINT "project_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "channel" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
    );

    -- CreateTable
    CREATE TABLE "setting" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "maxWorkers" INTEGER NOT NULL DEFAULT 4,
        "backgroundLimitMinutes" INTEGER NOT NULL DEFAULT 30,
        "autoMerge" BOOLEAN NOT NULL DEFAULT false,
        "autoMergeMaxLines" INTEGER NOT NULL DEFAULT 200,
        "deliveryMaxAttempts" INTEGER NOT NULL DEFAULT 3,
        "deliveryRetryCeilingSeconds" INTEGER NOT NULL DEFAULT 60,
        "updatedAt" TEXT NOT NULL
    );

    -- CreateTable
    CREATE TABLE "supervisor" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "sessionId" TEXT,
        "title" TEXT NOT NULL,
        "reason" TEXT NOT NULL,
        "status" TEXT NOT NULL DEFAULT 'active',
        "createdAt" TEXT NOT NULL,
        "closedAt" TEXT
    );

    -- CreateTable
    CREATE TABLE "supervisor_ticket" (
        "supervisorId" TEXT NOT NULL,
        "ticketId" TEXT NOT NULL,
        "createdAt" TEXT NOT NULL,

        PRIMARY KEY ("supervisorId", "ticketId"),
        CONSTRAINT "supervisor_ticket_supervisorId_fkey" FOREIGN KEY ("supervisorId") REFERENCES "supervisor" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "supervisor_ticket_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "ticket" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    -- CreateTable
    CREATE TABLE "thread" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "channelId" TEXT NOT NULL,
        "projectId" TEXT,
        "refId" TEXT NOT NULL,
        "kind" TEXT NOT NULL,
        "title" TEXT NOT NULL,
        "url" TEXT,
        "createdAt" TEXT NOT NULL,
        "updatedAt" TEXT NOT NULL,
        "triage" TEXT NOT NULL DEFAULT 'pending',
        "triagedAt" TEXT,
        CONSTRAINT "thread_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "channel" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
        CONSTRAINT "thread_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project" ("id") ON DELETE SET NULL ON UPDATE CASCADE
    );

    -- CreateTable
    CREATE TABLE "trigger" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "channelId" TEXT NOT NULL,
        "threadId" TEXT NOT NULL,
        "kind" TEXT NOT NULL,
        "actorName" TEXT,
        "human" BOOLEAN NOT NULL DEFAULT true,
        "mentioned" BOOLEAN NOT NULL DEFAULT false,
        "text" TEXT NOT NULL,
        "url" TEXT,
        "at" TEXT NOT NULL,
        "ref" TEXT,
        CONSTRAINT "trigger_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "channel" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
        CONSTRAINT "trigger_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "thread" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    -- CreateTable
    CREATE TABLE "ticket" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "projectId" TEXT NOT NULL,
        "channelId" TEXT NOT NULL,
        "title" TEXT NOT NULL,
        "description" TEXT,
        "status" TEXT NOT NULL,
        "createdAt" TEXT NOT NULL,
        "updatedAt" TEXT NOT NULL,
        "startedAt" TEXT,
        "endedAt" TEXT,
        "prUrl" TEXT,
        "prState" TEXT,
        "ciState" TEXT,
        "paused" BOOLEAN NOT NULL DEFAULT false,
        "prepareError" TEXT,
        CONSTRAINT "ticket_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "ticket_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "channel" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
    );

    -- CreateTable
    CREATE TABLE "ticket_thread" (
        "ticketId" TEXT NOT NULL,
        "threadId" TEXT NOT NULL,
        "createdAt" TEXT NOT NULL,

        PRIMARY KEY ("ticketId", "threadId"),
        CONSTRAINT "ticket_thread_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "ticket" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "ticket_thread_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "thread" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    -- CreateTable
    CREATE TABLE "ticket_link" (
        "ticketId" TEXT NOT NULL,
        "relatedId" TEXT NOT NULL,
        "kind" TEXT NOT NULL,
        "createdAt" TEXT NOT NULL,

        PRIMARY KEY ("ticketId", "relatedId", "kind"),
        CONSTRAINT "ticket_link_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "ticket" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "ticket_link_relatedId_fkey" FOREIGN KEY ("relatedId") REFERENCES "ticket" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    -- CreateTable
    CREATE TABLE "worker" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "ticketId" TEXT NOT NULL,
        "status" TEXT NOT NULL,
        "createdAt" TEXT NOT NULL,
        "startedAt" TEXT,
        "endedAt" TEXT,
        "title" TEXT,
        "endedReason" TEXT,
        "branch" TEXT,
        "worktree" TEXT,
        "reportState" TEXT,
        "report" TEXT,
        "reportAt" TEXT,
        "backgroundUntil" TEXT,
        "recoveryNote" TEXT,
        CONSTRAINT "worker_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "ticket" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    -- CreateIndex
    CREATE INDEX "channel_account_channelId_role_idx" ON "channel_account"("channelId", "role");

    -- CreateIndex
    CREATE UNIQUE INDEX "channel_account_channelId_role_name_key" ON "channel_account"("channelId", "role", "name");

    -- CreateIndex
    CREATE UNIQUE INDEX "ci_watch_channelId_kind_ref_key" ON "ci_watch"("channelId", "kind", "ref");

    -- CreateIndex
    CREATE INDEX "source_state_updatedAt_idx" ON "source_state"("updatedAt");

    -- CreateIndex
    CREATE INDEX "inbox_type_projectId_status_idx" ON "inbox"("type", "projectId", "status");

    -- CreateIndex
    CREATE INDEX "inbox_type_status_createdAt_idx" ON "inbox"("type", "status", "createdAt");

    -- CreateIndex
    CREATE INDEX "inbox_status_createdAt_idx" ON "inbox"("status", "createdAt");

    -- CreateIndex
    CREATE INDEX "inbox_ticketId_seq_idx" ON "inbox"("ticketId", "seq");

    -- CreateIndex
    CREATE INDEX "inbox_status_nextRetryAt_idx" ON "inbox"("status", "nextRetryAt");

    -- CreateIndex
    CREATE UNIQUE INDEX "project_workspaceId_key" ON "project"("workspaceId");

    -- CreateIndex
    CREATE UNIQUE INDEX "project_channelId_name_key" ON "project"("channelId", "name");

    -- CreateIndex
    CREATE INDEX "supervisor_status_idx" ON "supervisor"("status");

    -- CreateIndex
    CREATE INDEX "supervisor_ticket_ticketId_idx" ON "supervisor_ticket"("ticketId");

    -- CreateIndex
    CREATE INDEX "thread_updatedAt_idx" ON "thread"("updatedAt");

    -- CreateIndex
    CREATE INDEX "thread_projectId_idx" ON "thread"("projectId");

    -- CreateIndex
    CREATE INDEX "thread_triage_idx" ON "thread"("triage");

    -- CreateIndex
    CREATE UNIQUE INDEX "thread_channelId_refId_key" ON "thread"("channelId", "refId");

    -- CreateIndex
    CREATE INDEX "trigger_threadId_at_idx" ON "trigger"("threadId", "at");

    -- CreateIndex
    CREATE INDEX "trigger_channelId_at_idx" ON "trigger"("channelId", "at");

    -- CreateIndex
    CREATE INDEX "trigger_at_idx" ON "trigger"("at");

    -- CreateIndex
    CREATE INDEX "trigger_ref_idx" ON "trigger"("ref");

    -- CreateIndex
    CREATE INDEX "ticket_projectId_status_idx" ON "ticket"("projectId", "status");

    -- CreateIndex
    CREATE INDEX "ticket_status_updatedAt_idx" ON "ticket"("status", "updatedAt");

    -- CreateIndex
    CREATE INDEX "ticket_thread_ticketId_createdAt_idx" ON "ticket_thread"("ticketId", "createdAt");

    -- CreateIndex
    CREATE INDEX "ticket_thread_threadId_idx" ON "ticket_thread"("threadId");

    -- CreateIndex
    CREATE INDEX "ticket_link_relatedId_idx" ON "ticket_link"("relatedId");

    -- CreateIndex
    CREATE INDEX "worker_ticketId_createdAt_idx" ON "worker"("ticketId", "createdAt");

    -- CreateIndex
    CREATE INDEX "worker_status_idx" ON "worker"("status");
  `,
	"20261117170000_project_workspace": `
    -- RedefineTables
    PRAGMA defer_foreign_keys=ON;
    PRAGMA foreign_keys=OFF;
    CREATE TABLE "new_project" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "name" TEXT NOT NULL,
        "workspaceId" TEXT NOT NULL,
        "directory" TEXT NOT NULL,
        "remoteUrl" TEXT,
        "enabled" BOOLEAN NOT NULL DEFAULT true,
        "orchestratorSessionId" TEXT,
        "createdAt" TEXT NOT NULL,
        "updatedAt" TEXT NOT NULL
    );
    INSERT INTO "new_project" ("createdAt", "directory", "id", "name", "orchestratorSessionId", "updatedAt", "workspaceId") SELECT "createdAt", "directory", "id", "name", "orchestratorSessionId", "updatedAt", "workspaceId" FROM "project";
    DROP TABLE "project";
    ALTER TABLE "new_project" RENAME TO "project";
    CREATE UNIQUE INDEX "project_workspaceId_key" ON "project"("workspaceId");
    PRAGMA foreign_keys=ON;
    PRAGMA defer_foreign_keys=OFF;
  `,
	"20261124160208_answer_relayed_at": `
    -- AlterTable
    ALTER TABLE "inbox" ADD COLUMN "answerRelayedAt" TEXT;

    -- 已经答过、也早已被消费的历史答案不算待投递：不补这一列，升级后第一轮就会把它们
    -- 当成新答案重新播报一遍。
    UPDATE "inbox" SET "answerRelayedAt" = COALESCE("answeredAt", "doneAt", "createdAt") WHERE "answer" IS NOT NULL;
  `,
	"20261124230000_ticket_stage": `
    -- 票的阶段与官方对齐：waiting 拆成 queued（还没派工）与 idle（跑过一轮、等新触发）。
    -- 有 Worker 记录说明已经派过工，其余是还没派工的新票。
    UPDATE "ticket" SET "status" = 'idle' WHERE "status" = 'waiting' AND EXISTS (SELECT 1 FROM "worker" WHERE "worker"."ticketId" = "ticket"."id");
    UPDATE "ticket" SET "status" = 'queued' WHERE "status" = 'waiting';
  `,
	"20261217032146_authorization_snapshot": `
    -- CreateTable
    CREATE TABLE "source_admin" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "channelId" TEXT NOT NULL,
        "identity" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "enabled" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TEXT NOT NULL
    );

    -- CreateTable
    CREATE TABLE "ticket_authorization" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "ticketId" TEXT NOT NULL,
        "channelId" TEXT NOT NULL,
        "triggerId" TEXT,
        "threadId" TEXT,
        "actorName" TEXT,
        "actorId" TEXT,
        "basis" TEXT NOT NULL,
        "scope" TEXT NOT NULL,
        "policyDigest" TEXT NOT NULL,
        "createdAt" TEXT NOT NULL,
        "recheckedAt" TEXT,
        "recheckResult" TEXT,
        "recheckReason" TEXT,
        "revokedAt" TEXT,
        CONSTRAINT "ticket_authorization_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "ticket" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    -- CreateIndex
    CREATE INDEX "source_admin_channelId_enabled_idx" ON "source_admin"("channelId", "enabled");

    -- CreateIndex
    CREATE UNIQUE INDEX "source_admin_channelId_identity_key" ON "source_admin"("channelId", "identity");

    -- CreateIndex
    CREATE INDEX "ticket_authorization_ticketId_createdAt_idx" ON "ticket_authorization"("ticketId", "createdAt");

    -- CreateIndex
    CREATE INDEX "ticket_authorization_triggerId_idx" ON "ticket_authorization"("triggerId");
  `,
	"20261217032356_worker_priority": `
    -- AlterTable
    ALTER TABLE "worker" ADD COLUMN "priority" TEXT NOT NULL DEFAULT 'background';

    -- DropIndex
    DROP INDEX "worker_status_idx";

    -- CreateIndex
    CREATE INDEX "worker_status_priority_createdAt_idx" ON "worker"("status", "priority", "createdAt");
  `,
	"20261217032410_trigger_disposition_trace": `
    -- CreateTable
    CREATE TABLE "trigger_route" (
        "triggerId" TEXT NOT NULL PRIMARY KEY,
        "requeuedAt" TEXT,
        "createdAt" TEXT NOT NULL,
        CONSTRAINT "trigger_route_triggerId_fkey" FOREIGN KEY ("triggerId") REFERENCES "trigger" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    -- CreateTable
    CREATE TABLE "trigger_fanout" (
        "triggerId" TEXT NOT NULL,
        "ticketId" TEXT NOT NULL,
        "role" TEXT NOT NULL,
        "createdAt" TEXT NOT NULL,

        PRIMARY KEY ("triggerId", "ticketId"),
        CONSTRAINT "trigger_fanout_triggerId_fkey" FOREIGN KEY ("triggerId") REFERENCES "trigger" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "trigger_fanout_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "ticket" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    -- CreateTable
    CREATE TABLE "trigger_handback" (
        "triggerId" TEXT NOT NULL,
        "ticketId" TEXT NOT NULL,
        "reason" TEXT NOT NULL,
        "at" TEXT NOT NULL,

        PRIMARY KEY ("triggerId", "ticketId"),
        CONSTRAINT "trigger_handback_triggerId_fkey" FOREIGN KEY ("triggerId") REFERENCES "trigger" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "trigger_handback_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "ticket" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    -- CreateTable
    CREATE TABLE "trigger_disposition" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "triggerId" TEXT NOT NULL,
        "stage" TEXT NOT NULL,
        "outcome" TEXT NOT NULL,
        "reason" TEXT NOT NULL,
        "at" TEXT NOT NULL,
        "ticketId" TEXT,
        CONSTRAINT "trigger_disposition_triggerId_fkey" FOREIGN KEY ("triggerId") REFERENCES "trigger" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "trigger_disposition_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "ticket" ("id") ON DELETE SET NULL ON UPDATE CASCADE
    );

    -- CreateIndex
    CREATE INDEX "trigger_fanout_ticketId_idx" ON "trigger_fanout"("ticketId");

    -- CreateIndex
    CREATE INDEX "trigger_handback_ticketId_idx" ON "trigger_handback"("ticketId");

    -- CreateIndex
    CREATE INDEX "trigger_disposition_triggerId_at_idx" ON "trigger_disposition"("triggerId", "at");

    -- CreateIndex
    CREATE INDEX "trigger_disposition_ticketId_idx" ON "trigger_disposition"("ticketId");

    INSERT OR IGNORE INTO "trigger_route" ("triggerId", "requeuedAt", "createdAt")
    SELECT substr("name", 9),
           CASE WHEN json_extract("value", '$.requeued') IN (1, 'true') THEN COALESCE(CAST(json_extract("value", '$.at') AS TEXT), "updatedAt") ELSE NULL END,
           COALESCE(CAST(json_extract("value", '$.at') AS TEXT), "updatedAt")
    FROM "source_state"
    WHERE "name" LIKE 'routing:%'
      AND json_valid("value")
      AND EXISTS (SELECT 1 FROM "trigger" WHERE "trigger"."id" = substr("source_state"."name", 9));

    INSERT OR IGNORE INTO "trigger_fanout" ("triggerId", "ticketId", "role", "createdAt")
    SELECT substr(ss."name", 9),
           CAST(f."value" AS TEXT),
           'follow',
           COALESCE(CAST(json_extract(ss."value", '$.at') AS TEXT), ss."updatedAt")
    FROM "source_state" ss, json_each(ss."value", '$.fanout') f
    WHERE ss."name" LIKE 'routing:%'
      AND json_valid(ss."value")
      AND EXISTS (SELECT 1 FROM "trigger" t WHERE t."id" = substr(ss."name", 9))
      AND EXISTS (SELECT 1 FROM "ticket" tk WHERE tk."id" = CAST(f."value" AS TEXT));

    INSERT OR IGNORE INTO "trigger_handback" ("triggerId", "ticketId", "reason", "at")
    SELECT substr(ss."name", 9),
           CAST(json_extract(h."value", '$.ticketId') AS TEXT),
           COALESCE(CAST(json_extract(h."value", '$.reason') AS TEXT), ''),
           COALESCE(CAST(json_extract(h."value", '$.at') AS TEXT), ss."updatedAt")
    FROM "source_state" ss, json_each(ss."value", '$.handbacks') h
    WHERE ss."name" LIKE 'routing:%'
      AND json_valid(ss."value")
      AND EXISTS (SELECT 1 FROM "trigger" t WHERE t."id" = substr(ss."name", 9))
      AND EXISTS (SELECT 1 FROM "ticket" tk WHERE tk."id" = CAST(json_extract(h."value", '$.ticketId') AS TEXT));

    -- admission:last_drop 没有触发 ID：匹配已有触发，匹配不到时补历史过滤记录。
    INSERT OR IGNORE INTO "thread" ("id", "channelId", "projectId", "refId", "kind", "title", "url", "createdAt", "updatedAt", "triage", "triagedAt")
    SELECT CAST(json_extract(ss."value", '$.threadId') AS TEXT),
           ss."channelId",
           NULL,
           CASE
             WHEN substr(CAST(json_extract(ss."value", '$.threadId') AS TEXT), length(ss."channelId") + 2) <> ''
               THEN substr(CAST(json_extract(ss."value", '$.threadId') AS TEXT), length(ss."channelId") + 2)
             ELSE CAST(json_extract(ss."value", '$.threadId') AS TEXT)
           END,
           CASE WHEN ss."channelId" IN ('feishu', 'qq', 'wechat', 'ds-bot') THEN 'chat' ELSE 'issue' END,
           '历史过滤记录',
           NULL,
           COALESCE(CAST(json_extract(ss."value", '$.at') AS TEXT), ss."updatedAt"),
           COALESCE(CAST(json_extract(ss."value", '$.at') AS TEXT), ss."updatedAt"),
           'pending',
           NULL
    FROM "source_state" ss
    WHERE ss."name" = 'admission:last_drop'
      AND json_valid(ss."value")
      AND json_extract(ss."value", '$.threadId') IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM "thread" th WHERE th."id" = CAST(json_extract(ss."value", '$.threadId') AS TEXT))
      AND EXISTS (SELECT 1 FROM "channel" c WHERE c."id" = ss."channelId");

    INSERT OR IGNORE INTO "trigger" ("id", "channelId", "threadId", "kind", "actorName", "human", "mentioned", "text", "url", "at", "ref")
    SELECT 'legacy-drop:' || ss."channelId",
           ss."channelId",
           CAST(json_extract(ss."value", '$.threadId') AS TEXT),
           'comment',
           COALESCE(CAST(json_extract(ss."value", '$.actor') AS TEXT), 'unknown'),
           1,
           1,
           '',
           NULL,
           COALESCE(CAST(json_extract(ss."value", '$.at') AS TEXT), ss."updatedAt"),
           NULL
    FROM "source_state" ss
    WHERE ss."name" = 'admission:last_drop'
      AND json_valid(ss."value")
      AND json_extract(ss."value", '$.threadId') IS NOT NULL
      AND EXISTS (SELECT 1 FROM "thread" th WHERE th."id" = CAST(json_extract(ss."value", '$.threadId') AS TEXT))
      AND NOT EXISTS (
        SELECT 1 FROM "trigger" t
        WHERE t."channelId" = ss."channelId"
          AND t."threadId" = CAST(json_extract(ss."value", '$.threadId') AS TEXT)
          AND t."actorName" = COALESCE(CAST(json_extract(ss."value", '$.actor') AS TEXT), 'unknown')
      );

    INSERT OR IGNORE INTO "trigger_disposition" ("id", "triggerId", "stage", "outcome", "reason", "at", "ticketId")
    SELECT 'legacy-drop:' || ss."channelId",
           (
             SELECT t."id" FROM "trigger" t
             WHERE t."channelId" = ss."channelId"
               AND t."threadId" = CAST(json_extract(ss."value", '$.threadId') AS TEXT)
               AND t."actorName" = COALESCE(CAST(json_extract(ss."value", '$.actor') AS TEXT), 'unknown')
             ORDER BY t."at" DESC, t."id" DESC
             LIMIT 1
           ),
           'admission',
           COALESCE(CAST(json_extract(ss."value", '$.reason') AS TEXT), 'rejected'),
           CASE CAST(json_extract(ss."value", '$.reason') AS TEXT)
             WHEN 'not_administrator' THEN '发送者不在管理员名单中；请由管理员发起，或将其加入管理员名单'
             WHEN 'user_not_allowed' THEN '发送者不在允许名单中；请由管理员将其加入渠道允许名单'
             WHEN 'user_denied' THEN '发送者已被加入黑名单；请调整渠道黑名单后再试'
             ELSE '未通过来源准入'
           END,
           COALESCE(CAST(json_extract(ss."value", '$.at') AS TEXT), ss."updatedAt"),
           NULL
    FROM "source_state" ss
    WHERE ss."name" = 'admission:last_drop'
      AND json_valid(ss."value")
      AND json_extract(ss."value", '$.threadId') IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM "trigger" t
        WHERE t."id" = (
          SELECT t2."id" FROM "trigger" t2
          WHERE t2."channelId" = ss."channelId"
            AND t2."threadId" = CAST(json_extract(ss."value", '$.threadId') AS TEXT)
            AND t2."actorName" = COALESCE(CAST(json_extract(ss."value", '$.actor') AS TEXT), 'unknown')
          ORDER BY t2."at" DESC, t2."id" DESC
          LIMIT 1
        )
      );

    DELETE FROM "source_state" WHERE "name" LIKE 'routing:%' OR "name" = 'admission:last_drop';
  `,
	"20261217032626_reply_purpose": `
    -- AlterTable
    ALTER TABLE "inbox" ADD COLUMN "dedupeKey" TEXT;
    ALTER TABLE "inbox" ADD COLUMN "replyPurpose" TEXT;

    -- 历史 ask 行沿用 attention，历史 notice 不根据正文猜目的。
    UPDATE "inbox" SET "replyPurpose" = 'attention' WHERE "kind" = 'ask';

    -- CreateIndex
    CREATE INDEX "inbox_triggerId_replyPurpose_status_idx" ON "inbox"("triggerId", "replyPurpose", "status");

    -- 同一触发下 ack / answer / result 各占一个位置，互不阻挡。
    CREATE UNIQUE INDEX "inbox_reply_ack_trigger_unique" ON "inbox"("triggerId") WHERE "replyPurpose" = 'ack' AND "triggerId" IS NOT NULL;
    CREATE UNIQUE INDEX "inbox_reply_answer_trigger_unique" ON "inbox"("triggerId") WHERE "replyPurpose" = 'answer' AND "triggerId" IS NOT NULL;
    CREATE UNIQUE INDEX "inbox_reply_result_trigger_unique" ON "inbox"("triggerId") WHERE "replyPurpose" = 'result' AND "triggerId" IS NOT NULL;

    -- 首次发送与重试共用一个幂等键；attention 的同题防重只约束 pending 行。
    CREATE UNIQUE INDEX "inbox_reply_dedupe_unique" ON "inbox"("dedupeKey") WHERE "dedupeKey" IS NOT NULL AND "replyPurpose" IN ('ack', 'answer', 'result');
    CREATE UNIQUE INDEX "inbox_attention_pending_dedupe_unique" ON "inbox"("dedupeKey") WHERE "dedupeKey" IS NOT NULL AND "replyPurpose" = 'attention' AND "status" = 'pending';
  `,
	"20261217060000_send_channel_notice": `
    -- AlterTable
    ALTER TABLE "inbox" ADD COLUMN "channelId" TEXT;
    ALTER TABLE "inbox" ADD COLUMN "targetType" TEXT;
    ALTER TABLE "inbox" ADD COLUMN "targetId" TEXT;

    -- CreateIndex
    CREATE INDEX "inbox_replyPurpose_status_channelId_idx" ON "inbox"("replyPurpose", "status", "channelId");

    -- 同一目标、目的与正文或调用方幂等键只允许一条单向通知
    CREATE UNIQUE INDEX "inbox_reply_notice_dedupe_unique" ON "inbox"("dedupeKey") WHERE "dedupeKey" IS NOT NULL AND "replyPurpose" = 'notice';
  `,
	"20261217070000_ask_user_only_attention": `
    -- 提问只由 ask_user 创建；历史 replyPurpose=attention 行保留按兼容读取，不清理真实数据。
    DROP INDEX IF EXISTS "inbox_attention_pending_dedupe_unique";

    -- 新 ask 行不再写 replyPurpose=attention，按 pending ask 的幂等键约束同题防重。
    CREATE UNIQUE INDEX "inbox_ask_pending_dedupe_unique" ON "inbox"("dedupeKey") WHERE "dedupeKey" IS NOT NULL AND "kind" = 'ask' AND "status" = 'pending';
  `,
	"20261217080000_inbox_delivery_state": `
    PRAGMA defer_foreign_keys=ON;
    PRAGMA foreign_keys=OFF;
    CREATE TABLE "new_inbox" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "seq" BIGINT NOT NULL,
        "type" TEXT NOT NULL,
        "projectId" TEXT,
        "supervisorId" TEXT,
        "origin" TEXT NOT NULL,
        "status" TEXT NOT NULL DEFAULT 'pending',
        "deliveryState" TEXT NOT NULL DEFAULT 'none',
        "kind" TEXT NOT NULL,
        "replyPurpose" TEXT,
        "dedupeKey" TEXT,
        "channelId" TEXT,
        "targetType" TEXT,
        "targetId" TEXT,
        "title" TEXT,
        "message" TEXT NOT NULL,
        "createdAt" TEXT NOT NULL,
        "doneAt" TEXT,
        "closedAt" TEXT,
        "closedReason" TEXT,
        "deliveryAttempts" INTEGER NOT NULL DEFAULT 0,
        "deliveryError" TEXT,
        "nextRetryAt" TEXT,
        "deliveredAt" TEXT,
        "readAt" TEXT,
        "escalations" INTEGER NOT NULL DEFAULT 0,
        "lastEscalatedAt" TEXT,
        "answer" TEXT,
        "answeredBy" TEXT,
        "answeredAt" TEXT,
        "answerRelayedAt" TEXT,
        "triggerId" TEXT,
        "threadId" TEXT,
        "ticketId" TEXT,
        "workerId" TEXT,
        CONSTRAINT "inbox_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "inbox_supervisorId_fkey" FOREIGN KEY ("supervisorId") REFERENCES "supervisor" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "inbox_triggerId_fkey" FOREIGN KEY ("triggerId") REFERENCES "trigger" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
        CONSTRAINT "inbox_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "thread" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
        CONSTRAINT "inbox_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "ticket" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "inbox_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "worker" ("id") ON DELETE SET NULL ON UPDATE CASCADE
    );
    INSERT INTO "new_inbox" ("answer", "answerRelayedAt", "answeredAt", "answeredBy", "channelId", "createdAt", "dedupeKey", "deliveryAttempts", "deliveryError", "doneAt", "escalations", "id", "kind", "lastEscalatedAt", "message", "nextRetryAt", "origin", "projectId", "readAt", "replyPurpose", "seq", "status", "supervisorId", "targetId", "targetType", "threadId", "ticketId", "title", "triggerId", "type", "workerId") SELECT "answer", "answerRelayedAt", "answeredAt", "answeredBy", "channelId", "createdAt", "dedupeKey", "deliveryAttempts", "deliveryError", "doneAt", "escalations", "id", "kind", "lastEscalatedAt", "message", "nextRetryAt", "origin", "projectId", "readAt", "replyPurpose", "seq", "status", "supervisorId", "targetId", "targetType", "threadId", "ticketId", "title", "triggerId", "type", "workerId" FROM "inbox";

    UPDATE "new_inbox" SET
        "status" = CASE WHEN "doneAt" IS NOT NULL OR "answer" IS NOT NULL THEN 'done' ELSE 'pending' END,
        "deliveryState" = 'failed'
    WHERE "status" = 'stalled';

    UPDATE "new_inbox" SET "deliveryState" = CASE
        WHEN "deliveryError" = 'publishing' THEN 'sending'
        WHEN "deliveryError" IS NOT NULL OR "deliveryAttempts" > 0 THEN 'failed'
        ELSE 'queued'
    END
    WHERE "status" = 'pending';

    DROP TABLE "inbox";
    ALTER TABLE "new_inbox" RENAME TO "inbox";
    CREATE INDEX "inbox_type_projectId_status_idx" ON "inbox"("type", "projectId", "status");
    CREATE INDEX "inbox_type_status_createdAt_idx" ON "inbox"("type", "status", "createdAt");
    CREATE INDEX "inbox_status_createdAt_idx" ON "inbox"("status", "createdAt");
    CREATE INDEX "inbox_ticketId_seq_idx" ON "inbox"("ticketId", "seq");
    CREATE INDEX "inbox_deliveryState_nextRetryAt_idx" ON "inbox"("deliveryState", "nextRetryAt");
    CREATE INDEX "inbox_triggerId_replyPurpose_status_idx" ON "inbox"("triggerId", "replyPurpose", "status");
    CREATE INDEX "inbox_replyPurpose_status_channelId_idx" ON "inbox"("replyPurpose", "status", "channelId");
    CREATE UNIQUE INDEX "inbox_reply_ack_trigger_unique" ON "inbox"("triggerId") WHERE "replyPurpose" = 'ack' AND "triggerId" IS NOT NULL;
    CREATE UNIQUE INDEX "inbox_reply_answer_trigger_unique" ON "inbox"("triggerId") WHERE "replyPurpose" = 'answer' AND "triggerId" IS NOT NULL;
    CREATE UNIQUE INDEX "inbox_reply_result_trigger_unique" ON "inbox"("triggerId") WHERE "replyPurpose" = 'result' AND "triggerId" IS NOT NULL;
    CREATE UNIQUE INDEX "inbox_reply_dedupe_unique" ON "inbox"("dedupeKey") WHERE "dedupeKey" IS NOT NULL AND "replyPurpose" IN ('ack', 'answer', 'result');
    CREATE UNIQUE INDEX "inbox_reply_notice_dedupe_unique" ON "inbox"("dedupeKey") WHERE "dedupeKey" IS NOT NULL AND "replyPurpose" = 'notice';
    CREATE UNIQUE INDEX "inbox_ask_pending_dedupe_unique" ON "inbox"("dedupeKey") WHERE "dedupeKey" IS NOT NULL AND "kind" = 'ask' AND "status" = 'pending';
    PRAGMA foreign_keys=ON;
    PRAGMA defer_foreign_keys=OFF;
  `,
	"20261217090000_followup_ownership_release": `
    -- 任务与话题的订阅关系：source 是触发来源，followed 是显式跟进订阅，context 只投递上下文。
    ALTER TABLE "ticket_thread" ADD COLUMN "relation" TEXT NOT NULL DEFAULT 'followed';
    UPDATE "ticket_thread" SET "relation" = 'source'
    WHERE NOT EXISTS (
      SELECT 1 FROM "ticket_thread" AS "prior"
      WHERE "prior"."ticketId" = "ticket_thread"."ticketId"
        AND ("prior"."createdAt" < "ticket_thread"."createdAt"
          OR ("prior"."createdAt" = "ticket_thread"."createdAt" AND "prior"."threadId" < "ticket_thread"."threadId"))
    );

    -- 扇出事实保留投递时的订阅关系快照。
    ALTER TABLE "trigger_fanout" ADD COLUMN "relation" TEXT NOT NULL DEFAULT 'followed';

    -- 兼容尚未经过 20261217032410 的路由快照（已迁移的数据库为空操作）。
    INSERT OR IGNORE INTO "trigger_route" ("triggerId", "requeuedAt", "createdAt")
    SELECT substr("name", 9),
           CASE WHEN json_extract("value", '$.requeued') IN (1, 'true') THEN COALESCE(CAST(json_extract("value", '$.at') AS TEXT), "updatedAt") ELSE NULL END,
           COALESCE(CAST(json_extract("value", '$.at') AS TEXT), "updatedAt")
    FROM "source_state"
    WHERE "name" LIKE 'routing:%'
      AND json_valid("value")
      AND EXISTS (SELECT 1 FROM "trigger" WHERE "trigger"."id" = substr("source_state"."name", 9));

    INSERT OR IGNORE INTO "trigger_fanout" ("triggerId", "ticketId", "role", "relation", "createdAt")
    SELECT substr(ss."name", 9),
           CAST(f."value" AS TEXT),
           'follow',
           'followed',
           COALESCE(CAST(json_extract(ss."value", '$.at') AS TEXT), ss."updatedAt")
    FROM "source_state" ss, json_each(ss."value", '$.fanout') f
    WHERE ss."name" LIKE 'routing:%'
      AND json_valid(ss."value")
      AND EXISTS (SELECT 1 FROM "trigger" t WHERE t."id" = substr(ss."name", 9))
      AND EXISTS (SELECT 1 FROM "ticket" tk WHERE tk."id" = CAST(f."value" AS TEXT));

    INSERT OR IGNORE INTO "trigger_handback" ("triggerId", "ticketId", "reason", "at")
    SELECT substr(ss."name", 9),
           CAST(json_extract(h."value", '$.ticketId') AS TEXT),
           COALESCE(CAST(json_extract(h."value", '$.reason') AS TEXT), ''),
           COALESCE(CAST(json_extract(h."value", '$.at') AS TEXT), ss."updatedAt")
    FROM "source_state" ss, json_each(ss."value", '$.handbacks') h
    WHERE ss."name" LIKE 'routing:%'
      AND json_valid(ss."value")
      AND EXISTS (SELECT 1 FROM "trigger" t WHERE t."id" = substr(ss."name", 9))
      AND EXISTS (SELECT 1 FROM "ticket" tk WHERE tk."id" = CAST(json_extract(h."value", '$.ticketId') AS TEXT));

    DELETE FROM "source_state" WHERE "name" LIKE 'routing:%';

    UPDATE "trigger_fanout" SET "relation" = COALESCE((
      SELECT "ticket_thread"."relation" FROM "ticket_thread"
      JOIN "trigger" ON "trigger"."id" = "trigger_fanout"."triggerId"
      WHERE "ticket_thread"."ticketId" = "trigger_fanout"."ticketId"
        AND "ticket_thread"."threadId" = "trigger"."threadId"
    ), 'followed');

    -- 跟进归属与释放记录。
    ALTER TABLE "inbox" ADD COLUMN "claimedAt" TEXT;
    ALTER TABLE "inbox" ADD COLUMN "releasedAt" TEXT;
    ALTER TABLE "inbox" ADD COLUMN "releaseReason" TEXT;
    ALTER TABLE "inbox" ADD COLUMN "releasedTo" TEXT;

    CREATE INDEX "trigger_fanout_ticketId_createdAt_idx" ON "trigger_fanout"("ticketId", "createdAt");
    CREATE INDEX "trigger_handback_ticketId_at_idx" ON "trigger_handback"("ticketId", "at");
    CREATE INDEX "inbox_triggerId_ticketId_idx" ON "inbox"("triggerId", "ticketId");
    CREATE INDEX "inbox_ticketId_createdAt_idx" ON "inbox"("ticketId", "createdAt");

    -- 更早版本直接投给票的触发邮件没有路由行，按票订阅关系补出扇出事实。
    INSERT OR IGNORE INTO "trigger_route" ("triggerId", "requeuedAt", "createdAt")
    SELECT "inbox"."triggerId", NULL, MIN("inbox"."createdAt")
    FROM "inbox"
    WHERE "inbox"."kind" = 'trigger'
      AND "inbox"."ticketId" IS NOT NULL
      AND "inbox"."triggerId" IS NOT NULL
      AND EXISTS (SELECT 1 FROM "trigger" WHERE "trigger"."id" = "inbox"."triggerId")
    GROUP BY "inbox"."triggerId";

    INSERT OR IGNORE INTO "trigger_fanout" ("triggerId", "ticketId", "role", "relation", "createdAt")
    SELECT "inbox"."triggerId",
           "inbox"."ticketId",
           'follow',
           COALESCE("ticket_thread"."relation", 'followed'),
           MIN("inbox"."createdAt")
    FROM "inbox"
    JOIN "trigger" ON "trigger"."id" = "inbox"."triggerId"
    JOIN "ticket" ON "ticket"."id" = "inbox"."ticketId"
    LEFT JOIN "ticket_thread" ON "ticket_thread"."ticketId" = "inbox"."ticketId"
      AND "ticket_thread"."threadId" = "trigger"."threadId"
    WHERE "inbox"."kind" = 'trigger'
      AND "inbox"."ticketId" IS NOT NULL
      AND "inbox"."triggerId" IS NOT NULL
    GROUP BY "inbox"."triggerId", "inbox"."ticketId";
  `,
	"20261217100000_trigger_thread_links": `
    -- 多话题关联只作上下文：触发来源与附带关系拆到 trigger_thread，工单上下文单存。
    -- 既有 setting 表是历史遗留，不属于本次关联变更，不删除。

    -- CreateTable
    CREATE TABLE "trigger_thread" (
        "triggerId" TEXT NOT NULL,
        "threadId" TEXT NOT NULL,
        "relation" TEXT NOT NULL,
        "createdAt" TEXT NOT NULL,

        PRIMARY KEY ("triggerId", "threadId"),
        CONSTRAINT "trigger_thread_triggerId_fkey" FOREIGN KEY ("triggerId") REFERENCES "trigger" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "trigger_thread_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "thread" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    -- CreateTable
    CREATE TABLE "ticket_context_thread" (
        "ticketId" TEXT NOT NULL,
        "threadId" TEXT NOT NULL,
        "createdAt" TEXT NOT NULL,

        PRIMARY KEY ("ticketId", "threadId"),
        CONSTRAINT "ticket_context_thread_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "ticket" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "ticket_context_thread_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "thread" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );

    -- Backfill：现有 Trigger.threadId 就是唯一来源，全部回填为 primary。
    INSERT INTO "trigger_thread" ("triggerId", "threadId", "relation", "createdAt")
    SELECT "id", "threadId", 'primary', "at" FROM "trigger";

    -- RedefineTables
    PRAGMA defer_foreign_keys=ON;
    PRAGMA foreign_keys=OFF;
    CREATE TABLE "new_trigger" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "channelId" TEXT NOT NULL,
        "kind" TEXT NOT NULL,
        "actorName" TEXT,
        "human" BOOLEAN NOT NULL DEFAULT true,
        "mentioned" BOOLEAN NOT NULL DEFAULT false,
        "text" TEXT NOT NULL,
        "url" TEXT,
        "at" TEXT NOT NULL,
        "ref" TEXT,
        CONSTRAINT "trigger_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "channel" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
    );
    INSERT INTO "new_trigger" ("actorName", "at", "channelId", "human", "id", "kind", "mentioned", "ref", "text", "url") SELECT "actorName", "at", "channelId", "human", "id", "kind", "mentioned", "ref", "text", "url" FROM "trigger";
    DROP TABLE "trigger";
    ALTER TABLE "new_trigger" RENAME TO "trigger";
    CREATE INDEX "trigger_channelId_at_idx" ON "trigger"("channelId", "at");
    CREATE INDEX "trigger_at_idx" ON "trigger"("at");
    CREATE INDEX "trigger_ref_idx" ON "trigger"("ref");
    PRAGMA foreign_keys=ON;
    PRAGMA defer_foreign_keys=OFF;

    -- CreateIndex
    CREATE INDEX "trigger_thread_threadId_idx" ON "trigger_thread"("threadId");

    -- CreateIndex
    CREATE INDEX "ticket_context_thread_threadId_idx" ON "ticket_context_thread"("threadId");
  `
};
// src/database/models/channel.ts
var Channel = class extends Model {
	constructor(db) {
		super(db, "channel", "id");
	}
	async saveConfiguration(id, name, host, enabled, metadata, account, hostChanged = false) {
		const now = (/* @__PURE__ */ new Date()).toISOString();
		await this.db.transaction().execute(async (trx) => {
			const previous = await trx.selectFrom("channel").selectAll().where("id", "=", id).executeTakeFirst();
			const activation = await trx.selectFrom("source_state").select("name").where("channelId", "=", id).where("name", "=", "activation").executeTakeFirst();
			await trx.insertInto("channel").values({
				id,
				name,
				host,
				enabled: enabled ? 1 : 0,
				createdAt: now
			}).onConflict((oc) => oc.column("id").doUpdateSet({
				name,
				host,
				enabled: enabled ? 1 : 0
			})).execute();
			if (enabled && (!previous?.enabled || hostChanged || !activation)) {
				const observedAt = previous?.enabled && !hostChanged ? previous.createdAt : now;
				await trx.insertInto("source_state").values({
					channelId: id,
					name: "activation",
					value: JSON.stringify(observedAt),
					updatedAt: now
				}).onConflict((oc) => oc.columns(["channelId", "name"]).doUpdateSet({
					value: JSON.stringify(observedAt),
					updatedAt: now
				})).execute();
			}
			await trx.insertInto("source_state").values({
				channelId: id,
				name: "configuration",
				value: JSON.stringify(metadata),
				updatedAt: now
			}).onConflict((oc) => oc.columns(["channelId", "name"]).doUpdateSet({
				value: JSON.stringify(metadata),
				updatedAt: now
			})).execute();
			if (account) {
				await trx.deleteFrom("channel_account").where("channelId", "=", id).where("role", "=", "bot").execute();
				await trx.insertInto("channel_account").values({
					id: `${id}:bot`,
					channelId: id,
					role: "bot",
					name: account.name,
					avatar: account.avatar,
					status: "online",
					createdAt: now
				}).execute();
			}
		});
	}
	async removeMeshBinding() {
		await this.db.transaction().execute(async (trx) => {
			await trx.updateTable("channel").set({ enabled: 0 }).where("id", "=", "ds-bot").execute();
			await trx.deleteFrom("source_state").where("channelId", "=", "ds-bot").where("name", "=", "configuration").execute();
			await trx.deleteFrom("channel_account").where("channelId", "=", "ds-bot").where("role", "=", "bot").execute();
		});
	}
	async removeCredentials(id) {
		await this.db.transaction().execute(async (trx) => {
			await trx.updateTable("channel").set({ enabled: 0 }).where("id", "=", id).execute();
			if (id === "ds-bot") {
				await trx.updateTable("channel_account").set({ status: "offline" }).where("channelId", "=", id).execute();
				return;
			}
			await trx.deleteFrom("channel_account").where("channelId", "=", id).where("role", "=", "bot").execute();
			await trx.updateTable("channel_account").set({ status: "offline" }).where("channelId", "=", id).where("role", "=", "admin").execute();
		});
	}
	async findEnabled() {
		return this.db.selectFrom("channel").selectAll().where("enabled", "=", 1).orderBy("id").execute();
	}
	async setEnabled(id, enabled) {
		await this.db.updateTable("channel").set({ enabled: enabled ? 1 : 0 }).where("id", "=", id).execute();
	}
	async findById(id) {
		return this.db.selectFrom("channel").selectAll().where("id", "=", id).executeTakeFirst();
	}
	async listAll() {
		return this.db.selectFrom("channel").selectAll().orderBy("id").execute();
	}
};
// src/database/models/channel-account.ts
var ChannelAccount = class extends Model {
	constructor(db) {
		super(db, "channel_account", "id");
	}
	async findByChannel(channelId) {
		return this.db.selectFrom("channel_account").selectAll().where("channelId", "=", channelId).orderBy("role").orderBy("name").execute();
	}
	async findByRole(channelId, role) {
		return this.db.selectFrom("channel_account").selectAll().where("channelId", "=", channelId).where("role", "=", role).orderBy("name").execute();
	}
	async findByName(channelId, role, name) {
		return this.db.selectFrom("channel_account").selectAll().where("channelId", "=", channelId).where("role", "=", role).where("name", "=", name).executeTakeFirst();
	}
	async setStatus(id, status) {
		await this.db.updateTable("channel_account").set({ status }).where("id", "=", id).execute();
	}
	async findById(id) {
		return this.db.selectFrom("channel_account").selectAll().where("id", "=", id).executeTakeFirst();
	}
	async listAll() {
		return this.db.selectFrom("channel_account").selectAll().orderBy("id").execute();
	}
};
// src/database/models/ci-watch.ts
var CiWatch = class CiWatch extends Model {
	constructor(db) {
		super(db, "ci_watch", "id");
	}
	async findTarget(channelId, kind, ref) {
		return this.db.selectFrom("ci_watch").selectAll().where("channelId", "=", channelId).where("kind", "=", kind).where("ref", "=", ref).executeTakeFirst();
	}
	async listByChannel(channelId) {
		return this.db.selectFrom("ci_watch").selectAll().where("channelId", "=", channelId).orderBy("ref").execute();
	}
	async rotate(id, fingerprint, updatedAt, head = null) {
		await this.db.updateTable("ci_watch").set((eb) => ({
			fingerprint,
			head,
			updatedAt,
			revision: eb("revision", "+", 1)
		})).where("id", "=", id).execute();
	}
	async recordRevision(value) {
		return this.db.transaction().execute(async (trx) => {
			const model = new CiWatch(trx);
			const previous = await model.findTarget(value.channelId, value.kind, value.ref);
			if (!previous) {
				await model.create({
					...value,
					revision: 0
				});
				return {
					row: await model.findTarget(value.channelId, value.kind, value.ref),
					changed: true
				};
			}
			const changed = previous.fingerprint !== value.fingerprint || previous.head !== (value.head ?? null);
			if (changed) await model.rotate(previous.id, value.fingerprint, value.updatedAt, value.head ?? null);
			return {
				row: await model.findTarget(value.channelId, value.kind, value.ref),
				changed
			};
		});
	}
};
// src/database/models/delivery-ack.ts
const PREFIX = "delivery-ack:";
var DeliveryAck = class {
	db;
	constructor(db) {
		this.db = db;
	}
	name(inboxId) {
		return `${PREFIX}${inboxId}`;
	}
	async list(inboxIds) {
		const result = /* @__PURE__ */ new Map();
		if (!inboxIds.length) return result;
		const rows = await this.db.selectFrom("source_state").select([
			"name",
			"value",
			"updatedAt"
		]).where("name", "in", inboxIds.map((id) => this.name(id))).execute();
		for (const row of rows) {
			if (!row.name.startsWith(PREFIX)) continue;
			try {
				const parsed = JSON.parse(row.value);
				if (!parsed || typeof parsed !== "object") continue;
				const value = parsed;
				if (typeof value.attempts !== "number" || typeof value.status !== "string") continue;
				const legacyStalled = value.status === "stalled" && typeof value.deliveryState !== "string";
				if (typeof value.deliveryState !== "string" && !legacyStalled) continue;
				result.set(row.name.slice(13), {
					attempts: value.attempts,
					status: value.status,
					deliveryState: legacyStalled ? "failed" : value.deliveryState,
					error: typeof value.error === "string" ? value.error : null,
					at: typeof value.at === "string" ? value.at : row.updatedAt
				});
			} catch {}
		}
		return result;
	}
	async mark(channelId, inboxId, value) {
		await this.db.insertInto("source_state").values({
			channelId,
			name: this.name(inboxId),
			value: JSON.stringify(value),
			updatedAt: value.at
		}).onConflict((oc) => oc.columns(["channelId", "name"]).doUpdateSet({
			value: JSON.stringify(value),
			updatedAt: value.at
		})).execute();
	}
	async clear(inboxId) {
		await this.db.deleteFrom("source_state").where("name", "=", this.name(inboxId)).execute();
	}
};
// src/database/inbox-roles.ts
const roles$2 = {
	main: "orchestrator",
	project: "manager",
	supervisor: "supervisor",
	worker: "worker",
	user: "user",
	channel: "channel",
	system: "system"
};
const storedRole = {
	orchestrator: "main",
	manager: "project",
	supervisor: "supervisor",
	worker: "worker",
	user: "user",
	channel: "channel",
	system: "system"
};
function inboxRow(row) {
	return {
		...row,
		type: roles$2[row.type],
		origin: roles$2[row.origin],
		answeredBy: row.answeredBy && roles$2[row.answeredBy]
	};
}
function isPermanentDeliveryFailure(row) {
	return row.deliveryState === "failed" && row.nextRetryAt === null;
}
function isOpenAsk(row) {
	return row.kind === "ask" && row.status === "pending" && !isPermanentDeliveryFailure(row);
}
// src/database/models/inbox.ts
var Inbox = class Inbox extends Model {
	constructor(db) {
		super(db, "inbox", "id");
	}
	async nextSeq() {
		const row = await this.db.selectFrom("inbox").select(this.db.fn.max("seq").as("max")).executeTakeFirst();
		return Number(row?.max ?? 0) + 1;
	}
	async listPending(type, projectId) {
		const query = this.db.selectFrom("inbox").selectAll().where("type", "=", storedRole[type]).where("status", "=", "pending").where((eb) => eb.or([eb("deliveryState", "!=", "failed"), eb("nextRetryAt", "is not", null)]));
		return (await (projectId === void 0 ? query : query.where("projectId", "=", projectId)).orderBy("seq").execute()).map(inboxRow);
	}
	async countPending(type, projectId) {
		const query = this.db.selectFrom("inbox").select(this.db.fn.countAll().as("count")).where("type", "=", storedRole[type]).where("status", "=", "pending").where((eb) => eb.or([eb("deliveryState", "!=", "failed"), eb("nextRetryAt", "is not", null)]));
		const row = await (projectId === void 0 ? query : query.where("projectId", "=", projectId)).executeTakeFirst();
		return Number(row?.count ?? 0);
	}
	async listPendingAsk() {
		return (await this.db.selectFrom("inbox").selectAll().where("type", "=", "user").where("kind", "=", "ask").where("status", "=", "pending").where((eb) => eb.or([eb("deliveryState", "!=", "failed"), eb("nextRetryAt", "is not", null)])).orderBy("createdAt").execute()).map(inboxRow);
	}
	async markRead(ids, readAt) {
		if (ids.length === 0) return;
		await this.db.updateTable("inbox").set({ readAt }).where("id", "in", ids).execute();
	}
	async markDone(id, doneAt) {
		await this.db.updateTable("inbox").set({
			status: "done",
			doneAt
		}).where("id", "=", id).execute();
	}
	async answer(id, answer, answeredBy, answeredAt) {
		await this.db.updateTable("inbox").set({
			answer,
			answeredBy: storedRole[answeredBy],
			answeredAt,
			status: "done",
			doneAt: answeredAt
		}).where("id", "=", id).execute();
	}
	async recordDeliveryFailure(id, deliveryError, nextRetryAt) {
		await this.db.updateTable("inbox").set((eb) => ({
			deliveryState: "failed",
			deliveredAt: null,
			deliveryAttempts: eb("deliveryAttempts", "+", 1),
			deliveryError,
			nextRetryAt
		})).where("id", "=", id).execute();
		await new DeliveryAck(this.db).clear(id);
	}
	async recordAttemptFailure(id, deliveryError, nextRetryAt) {
		await this.db.updateTable("inbox").set({
			deliveryState: "failed",
			deliveredAt: null,
			deliveryError,
			nextRetryAt
		}).where("id", "=", id).execute();
		await new DeliveryAck(this.db).clear(id);
	}
	async markSending(id) {
		await this.db.updateTable("inbox").set((eb) => ({
			deliveryState: "sending",
			deliveredAt: null,
			deliveryAttempts: eb("deliveryAttempts", "+", 1),
			deliveryError: null,
			nextRetryAt: null
		})).where("id", "=", id).execute();
		await new DeliveryAck(this.db).clear(id);
	}
	async resetDelivery(id, deliveredAt = (/* @__PURE__ */ new Date()).toISOString()) {
		await this.db.updateTable("inbox").set({
			deliveryState: "sent",
			deliveredAt,
			deliveryAttempts: 0,
			deliveryError: null,
			nextRetryAt: null
		}).where("id", "=", id).execute();
		await new DeliveryAck(this.db).clear(id);
	}
	async markStalled(id, deliveryError) {
		await this.db.updateTable("inbox").set({
			deliveryState: "failed",
			deliveredAt: null,
			deliveryError,
			nextRetryAt: null
		}).where("id", "=", id).execute();
		await new DeliveryAck(this.db).clear(id);
	}
	async finishAnswer(id, doneAt) {
		await this.db.updateTable("inbox").set({
			status: "done",
			doneAt,
			answerRelayedAt: doneAt,
			deliveryState: "sent",
			deliveredAt: doneAt,
			deliveryAttempts: 0,
			deliveryError: null,
			nextRetryAt: null
		}).where("id", "=", id).execute();
		await new DeliveryAck(this.db).clear(id);
	}
	async settleAnswer(id, doneAt) {
		await this.db.updateTable("inbox").set({
			status: "done",
			doneAt,
			answerRelayedAt: doneAt,
			nextRetryAt: null
		}).where("id", "=", id).execute();
	}
	async listRetryable(now) {
		return (await this.db.selectFrom("inbox").selectAll().where("status", "=", "pending").where("deliveryState", "=", "failed").where("nextRetryAt", "is not", null).where("nextRetryAt", "<=", now).orderBy("nextRetryAt").execute()).map(inboxRow);
	}
	async escalate(id, lastEscalatedAt) {
		await this.db.updateTable("inbox").set((eb) => ({
			escalations: eb("escalations", "+", 1),
			lastEscalatedAt
		})).where("id", "=", id).execute();
	}
	async reassign(id, type, refs = {}) {
		await this.db.updateTable("inbox").set({
			type: storedRole[type],
			...refs
		}).where("id", "=", id).execute();
	}
	async findById(id) {
		const row = await this.db.selectFrom("inbox").selectAll().where("id", "=", id).executeTakeFirst();
		return row && inboxRow(row);
	}
	async listRecent(limit = 100) {
		return (await this.db.selectFrom("inbox").selectAll().orderBy("createdAt", "desc").orderBy("id").limit(Math.max(1, Math.min(1e3, limit))).execute()).map(inboxRow);
	}
	async isRoutedToManager(projectId, triggerId) {
		return await this.db.selectFrom("inbox").select("id").where("type", "=", storedRole.manager).where("origin", "=", storedRole.orchestrator).where("projectId", "=", projectId).where("triggerId", "=", triggerId).executeTakeFirst() !== void 0;
	}
	async enqueue(value) {
		if (![
			"user",
			"orchestrator",
			"manager",
			"supervisor"
		].includes(value.type)) throw new Error("invalid_inbox_recipient");
		const insert = async (trx) => {
			const model = new Inbox(trx);
			if (value.id) {
				const existing = await model.findById(value.id);
				if (existing) return existing;
				if (value.origin === "channel" && value.type === "manager" && value.kind === "trigger" && value.triggerId) {
					const prior = value.ticketId ? await trx.selectFrom("inbox").selectAll().where("triggerId", "=", value.triggerId).where("ticketId", "=", value.ticketId).where("origin", "=", "channel").where("type", "=", storedRole.manager).where("kind", "=", "trigger").executeTakeFirst() : await trx.selectFrom("inbox").selectAll().where("triggerId", "=", value.triggerId).where("ticketId", "is", null).where("origin", "=", "channel").where("type", "=", storedRole.manager).where("kind", "=", "trigger").executeTakeFirst();
					if (prior) return inboxRow(prior);
				}
			}
			const id = value.id ?? randomUUID();
			await model.create({
				id,
				seq: await model.nextSeq(),
				status: "pending",
				deliveryState: "queued",
				createdAt: (/* @__PURE__ */ new Date()).toISOString(),
				projectId: null,
				supervisorId: null,
				title: null,
				doneAt: null,
				closedAt: null,
				closedReason: null,
				deliveryError: null,
				nextRetryAt: null,
				deliveredAt: null,
				readAt: null,
				claimedAt: null,
				releasedAt: null,
				releaseReason: null,
				releasedTo: null,
				lastEscalatedAt: null,
				answer: null,
				answeredAt: null,
				triggerId: null,
				threadId: null,
				ticketId: null,
				workerId: null,
				...value,
				type: storedRole[value.type],
				origin: storedRole[value.origin],
				replyPurpose: value.replyPurpose && value.replyPurpose !== "attention" ? value.replyPurpose : null,
				dedupeKey: value.dedupeKey ?? null,
				answeredBy: value.answeredBy ? storedRole[value.answeredBy] : null
			});
			return await model.findById(id);
		};
		return this.db.isTransaction ? insert(this.db) : this.db.transaction().execute(insert);
	}
	async enqueueReply(value) {
		const findExisting = async (trx) => {
			const row = await trx.selectFrom("inbox").selectAll().where("triggerId", "=", value.triggerId).where("replyPurpose", "=", value.replyPurpose).executeTakeFirst();
			return row && inboxRow(row);
		};
		const insert = async (trx) => {
			const existing = await findExisting(trx);
			if (existing) return existing;
			return new Inbox(trx).enqueue(value);
		};
		try {
			return await (this.db.isTransaction ? insert(this.db) : this.db.transaction().execute(insert));
		} catch (error) {
			const existing = await findExisting(this.db);
			if (existing) return existing;
			throw error;
		}
	}
	async enqueueNotice(value) {
		const findExisting = async (trx) => {
			const row = await trx.selectFrom("inbox").selectAll().where("dedupeKey", "=", value.dedupeKey).where("replyPurpose", "=", "notice").executeTakeFirst();
			return row && inboxRow(row);
		};
		const insert = async (trx) => {
			const existing = await findExisting(trx);
			if (existing) return existing;
			return new Inbox(trx).enqueue(value);
		};
		try {
			return await (this.db.isTransaction ? insert(this.db) : this.db.transaction().execute(insert));
		} catch (error) {
			const existing = await findExisting(this.db);
			if (existing) return existing;
			throw error;
		}
	}
	async listByTicket(ticketId) {
		return (await this.db.selectFrom("inbox").selectAll().where("ticketId", "=", ticketId).orderBy("createdAt").orderBy("seq").execute()).map(inboxRow);
	}
	async listTriggerTicketIds(triggerId) {
		return (await this.db.selectFrom("inbox").select("ticketId").distinct().where("triggerId", "=", triggerId).where("ticketId", "is not", null).execute()).flatMap((row) => row.ticketId ? [row.ticketId] : []);
	}
	async rewriteTicketNotice(id, value) {
		await this.db.updateTable("inbox").set({
			type: storedRole.manager,
			origin: storedRole[value.origin],
			kind: "ticket",
			projectId: value.projectId,
			supervisorId: value.supervisorId,
			ticketId: value.ticketId,
			title: value.title,
			message: value.message,
			status: "pending",
			doneAt: null,
			readAt: null,
			deliveryState: "queued",
			deliveredAt: null,
			deliveryAttempts: 0,
			deliveryError: null,
			nextRetryAt: null,
			closedAt: null,
			closedReason: null
		}).where("id", "=", id).execute();
		await new DeliveryAck(this.db).clear(id);
		return this.findById(id);
	}
	async reopenTrigger(triggerId, ticketId, message, title, projectId, preferredId) {
		const run = async (trx) => {
			const rows = await trx.selectFrom("inbox").selectAll().where("triggerId", "=", triggerId).where("ticketId", "=", ticketId).where("kind", "in", ["trigger", "notice"]).orderBy("seq").execute();
			const target = (preferredId ? rows.find((row) => row.id === preferredId) : void 0) ?? rows.findLast((row) => row.kind === "trigger") ?? rows.findLast((row) => row.id.startsWith(`${triggerId}:inbox:`));
			if (!target) return void 0;
			await trx.updateTable("inbox").set({
				type: storedRole.manager,
				...projectId !== void 0 ? { projectId } : {},
				kind: "trigger",
				status: "pending",
				doneAt: null,
				readAt: null,
				claimedAt: null,
				releasedAt: null,
				releaseReason: null,
				releasedTo: null,
				deliveryState: "queued",
				deliveredAt: null,
				deliveryError: null,
				nextRetryAt: null,
				deliveryAttempts: 0,
				closedAt: null,
				closedReason: null,
				message,
				title
			}).where("id", "=", target.id).execute();
			return new Inbox(trx).findById(target.id);
		};
		return this.db.isTransaction ? run(this.db) : this.db.transaction().execute(run);
	}
	async listScoped(scope) {
		if (![
			"orchestrator",
			"manager",
			"supervisor"
		].includes(scope.type)) throw new Error("invalid_inbox_recipient");
		const base = () => this.db.selectFrom("inbox").selectAll().where("status", "=", "pending");
		const incoming = base().where("type", "=", storedRole[scope.type]);
		const undelivered = base().where("type", "=", "user").where("kind", "=", "notice").where("deliveryState", "=", "failed").where("nextRetryAt", "is", null);
		const [own, failed] = await Promise.all([scope.type === "manager" ? incoming.where("projectId", "=", scope.projectId).execute() : scope.type === "supervisor" ? incoming.where("supervisorId", "=", scope.supervisorId).execute() : incoming.execute(), scope.type === "manager" ? undelivered.where("projectId", "=", scope.projectId).execute() : scope.type === "supervisor" ? undelivered.where("supervisorId", "=", scope.supervisorId).execute() : undelivered.where("projectId", "is", null).where("supervisorId", "is", null).execute()]);
		return [...own, ...failed].map(inboxRow).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.seq - b.seq);
	}
	owns(row, scope) {
		if (![
			"orchestrator",
			"manager",
			"supervisor"
		].includes(scope.type)) return false;
		const scoped = scope.type === "manager" ? row.projectId === scope.projectId : scope.type === "supervisor" ? row.supervisorId === scope.supervisorId : true;
		if (row.type === scope.type) return scoped;
		return row.type === "user" && row.kind === "notice" && row.status === "pending" && row.deliveryState === "failed" && row.nextRetryAt === null && scoped && (scope.type !== "orchestrator" || row.projectId === null && row.supervisorId === null);
	}
	async completeScoped(ids, scope, now) {
		if (!ids.length) return 0;
		return this.db.transaction().execute(async (trx) => {
			const model = new Inbox(trx);
			const rows = await trx.selectFrom("inbox").selectAll().where("id", "in", [...new Set(ids)]).execute();
			if (rows.length !== new Set(ids).size || rows.some((row) => !model.owns(inboxRow(row), scope))) throw new Error("收件箱不存在或不属于当前身份");
			if (rows.some((row) => row.kind === "ask" && !row.answer)) throw new Error("answer_required");
			const result = await trx.updateTable("inbox").set({
				status: "done",
				doneAt: now
			}).where("id", "in", ids).where("status", "=", "pending").executeTakeFirst();
			return Number(result.numUpdatedRows);
		});
	}
	async answerScoped(id, text, scope, now) {
		return this.db.transaction().execute(async (trx) => {
			const model = new Inbox(trx);
			const row = await model.findById(id);
			if (!row || !model.owns(row, scope) || row.kind !== "ask" || row.status !== "pending") throw new Error("只能回答指向当前身份的 pending ask");
			await model.answer(id, text, scope.type, now);
			return row;
		});
	}
	async escalateScoped(id, scope, now) {
		return this.db.transaction().execute(async (trx) => {
			const model = new Inbox(trx);
			const row = await model.findById(id);
			if (!row || !model.owns(row, scope) || row.kind !== "ask" || row.status !== "pending") throw new Error("只能升级指向当前身份的 pending ask");
			if (scope.type === "orchestrator") throw new Error("主编排应通过 ask_user 询问人，不能自动升级");
			const supervisor = scope.type === "manager" && row.ticketId ? await trx.selectFrom("supervisor_ticket").innerJoin("supervisor", "supervisor.id", "supervisor_ticket.supervisorId").select("supervisor.id").where("ticketId", "=", row.ticketId).where("supervisor.status", "=", "active").orderBy("supervisor.createdAt").executeTakeFirst() : void 0;
			await trx.updateTable("inbox").set((eb) => ({
				type: supervisor ? "supervisor" : storedRole.orchestrator,
				supervisorId: supervisor?.id ?? (row.origin === "supervisor" ? row.supervisorId : null),
				escalations: eb("escalations", "+", 1),
				lastEscalatedAt: now,
				readAt: null,
				deliveryState: "queued",
				deliveryAttempts: 0,
				deliveredAt: null,
				deliveryError: null,
				nextRetryAt: null
			})).where("id", "=", id).execute();
			return await model.findById(id);
		});
	}
	async answerByUser(id, answer, answeredAt) {
		const row = await this.db.updateTable("inbox").set({
			answer,
			answeredBy: "user",
			answeredAt,
			status: "done",
			doneAt: answeredAt
		}).where("id", "=", id).where("type", "=", "user").where("kind", "=", "ask").where("status", "=", "pending").where((eb) => eb.or([eb("deliveryState", "!=", "failed"), eb("nextRetryAt", "is not", null)])).returningAll().executeTakeFirst();
		return row && inboxRow(row);
	}
	async enqueueAnswer(row) {
		if (!row.answer || !row.answeredBy || row.origin !== "orchestrator" && row.origin !== "manager" && row.origin !== "supervisor") return;
		const origin = row.answeredBy === "user" ? "channel" : row.answeredBy;
		await this.enqueue({
			id: `supermesh:answer:${row.id}`,
			type: row.origin,
			origin,
			kind: "notice",
			title: row.title,
			message: row.answer,
			projectId: row.projectId,
			supervisorId: row.supervisorId,
			ticketId: row.ticketId,
			workerId: row.workerId,
			threadId: row.threadId,
			triggerId: row.triggerId
		});
	}
	/**
	* 还没交出去的答案。
	*
	* 判据是 `answerRelayedAt` 为空，不是「有没有 answer」：答案一写下就已经 done，
	* 按 answer 扫会把历史上所有答过的 ask 每一轮都捞出来重投一遍。
	*/
	async listAnswered() {
		return (await this.db.selectFrom("inbox").selectAll().where("kind", "=", "ask").where("answer", "is not", null).where("answerRelayedAt", "is", null).where("status", "=", "done").orderBy("seq").execute()).map(inboxRow);
	}
	async relayAnswer(id, reason, doneAt) {
		await this.db.transaction().execute(async (trx) => {
			const model = new Inbox(trx);
			const row = await model.findById(id);
			if (!row?.answer || row.answerRelayedAt) return;
			await model.enqueue({
				id: `supermesh:answer-relay:${row.id}`,
				type: row.projectId ? "manager" : "orchestrator",
				projectId: row.projectId,
				origin: "system",
				kind: "notice",
				ticketId: row.ticketId,
				title: "答案未送达",
				message: `${reason}：${row.answer}`
			});
			await model.settleAnswer(row.id, doneAt);
		});
	}
	async returnPendingTicket(ticketId, reason, now) {
		const close = async (trx) => {
			const rows = await trx.selectFrom("inbox").select(["id", "deliveryState"]).where("ticketId", "=", ticketId).where("status", "=", "pending").where("kind", "!=", "trigger").execute();
			if (!rows.length) return;
			const ids = rows.map((row) => row.id);
			await trx.updateTable("inbox").set({
				status: "cancelled",
				closedAt: now,
				closedReason: reason.trim() || "ticket_cancelled"
			}).where("id", "in", ids).execute();
			const unfinished = rows.filter((row) => [
				"queued",
				"sending",
				"failed"
			].includes(row.deliveryState)).map((row) => row.id);
			if (unfinished.length) await trx.updateTable("inbox").set({
				deliveryState: "cancelled",
				nextRetryAt: null,
				deliveryError: null
			}).where("id", "in", unfinished).execute();
		};
		return this.db.isTransaction ? close(this.db) : this.db.transaction().execute(close);
	}
	async listDelivery() {
		return (await this.db.selectFrom("inbox").selectAll().where("type", "in", [
			storedRole.orchestrator,
			storedRole.manager,
			"supervisor"
		]).where("status", "=", "pending").orderBy("seq").execute()).map(inboxRow);
	}
	async hasPendingHumanTrigger(ticketId) {
		const row = await this.db.selectFrom("inbox").innerJoin("trigger", "trigger.id", "inbox.triggerId").select("inbox.id").where("inbox.ticketId", "=", ticketId).where("inbox.type", "=", storedRole.manager).where("inbox.kind", "=", "trigger").where("inbox.status", "=", "pending").where("trigger.human", "=", 1).executeTakeFirst();
		return Boolean(row);
	}
	async listOutgoing() {
		return (await this.db.selectFrom("inbox").selectAll().where("type", "=", "user").where((eb) => eb.or([eb("triggerId", "is not", null), eb("replyPurpose", "=", "notice")])).where("kind", "in", ["notice", "ask"]).where("status", "=", "pending").orderBy("seq").execute()).map(inboxRow);
	}
	async enqueueAsk(value) {
		const insert = async (trx) => {
			let query = trx.selectFrom("inbox").selectAll().where("kind", "=", "ask").where("status", "=", "pending").where((eb) => eb.or([eb("deliveryState", "!=", "failed"), eb("nextRetryAt", "is not", null)])).where("origin", "=", storedRole[value.origin]);
			if (value.workerId) query = query.where("workerId", "=", value.workerId);
			else if (value.origin === "manager" && value.ticketId) query = query.where("projectId", value.projectId ? "=" : "is", value.projectId ?? null).where("ticketId", "=", value.ticketId);
			else query = query.where("projectId", value.projectId ? "=" : "is", value.projectId ?? null).where("supervisorId", value.supervisorId ? "=" : "is", value.supervisorId ?? null).where("triggerId", value.triggerId ? "=" : "is", value.triggerId ?? null).where("message", "=", value.message);
			const pending = await query.executeTakeFirst();
			if (pending) {
				if (pending.message !== value.message) throw new Error(`当前工作线已有 pending ask：${pending.id}`);
				return inboxRow(pending);
			}
			return new Inbox(trx).enqueue({
				...value,
				kind: "ask"
			});
		};
		return this.db.isTransaction ? insert(this.db) : this.db.transaction().execute(insert);
	}
};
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
/**
* 归一化仓库路径：git remote 与 issue / PR 网页地址都归到 `owner/repo`（小写）。
* 话题 refId、项目 remoteUrl 和邮件里的 repository 用同一种形式，匹配不再受大小写影响。
*/
function repositoryOf(value) {
	if (!value) return null;
	const scp = /^git@[^/:]+:(.+)$/.exec(value);
	let path;
	if (scp) path = scp[1];
	else try {
		path = new URL(value).pathname;
	} catch {
		return null;
	}
	const topic = /^\/(.+?)\/(?:-\/)?(?:issues|pull|merge_requests|work_items)\/[1-9]\d*\/?$/.exec(path);
	return (topic ? topic[1] : path.replace(/^\/+/, "").replace(/\/+$/, "").replace(/\.git$/, "")).toLowerCase() || null;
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
// src/database/models/project.ts
var Project = class Project extends Model {
	constructor(db) {
		super(db, "project", "id");
	}
	async findByWorkspace(workspaceId) {
		return this.db.selectFrom("project").selectAll().where("workspaceId", "=", workspaceId).executeTakeFirst();
	}
	async setManager(id, managerSessionId, updatedAt) {
		await this.db.updateTable("project").set({
			orchestratorSessionId: managerSessionId,
			updatedAt
		}).where("id", "=", id).execute();
	}
	async findById(id) {
		return this.db.selectFrom("project").selectAll().where("id", "=", id).executeTakeFirst();
	}
	async listAll() {
		return this.db.selectFrom("project").selectAll().orderBy("id").execute();
	}
	async findBySession(sessionId) {
		const rows = await this.db.selectFrom("project").selectAll().where("orchestratorSessionId", "=", sessionId).limit(2).execute();
		if (rows.length > 1) throw new Error("session_binding_conflict");
		return rows[0];
	}
	async findByRemote(remoteUrl) {
		return this.db.selectFrom("project").selectAll().where("remoteUrl", "=", remoteUrl).executeTakeFirst();
	}
	async setEnabled(id, enabled, updatedAt) {
		let query = this.db.updateTable("project").set({
			enabled: enabled ? 1 : 0,
			updatedAt
		}).where("id", "=", id);
		if (enabled) query = query.where("remoteUrl", "is not", null).where("remoteUrl", "!=", "");
		return query.returningAll().executeTakeFirst();
	}
	async setRemoteUrl(id, remoteUrl, updatedAt) {
		await this.db.updateTable("project").set({
			remoteUrl,
			updatedAt
		}).where("id", "=", id).execute();
	}
	async disableUnavailable(workspaceIds, updatedAt) {
		let query = this.db.updateTable("project").set({
			enabled: 0,
			updatedAt
		}).where("enabled", "=", 1);
		if (workspaceIds.length) query = query.where("workspaceId", "not in", workspaceIds);
		await query.execute();
	}
	async rebindMovedThreads(workspaceIds, gitlabHost) {
		const available = new Set(workspaceIds);
		await this.db.transaction().execute(async (trx) => {
			const groups = /* @__PURE__ */ new Map();
			for (const row of await new Project(trx).listAll()) {
				if (!row.remoteUrl) continue;
				let remote;
				try {
					remote = parseRepositoryRemote(row.remoteUrl, gitlabHost);
				} catch {
					continue;
				}
				const scope = remote.platform === "github" ? `${remote.owner}/${remote.name}`.toLowerCase() : remote.webUrl;
				const group = groups.get(scope) ?? {
					channel: remote.platform,
					owners: [],
					displaced: []
				};
				if (row.enabled && available.has(row.workspaceId)) group.owners.push(row.id);
				else if (!row.enabled && !available.has(row.workspaceId)) group.displaced.push(row.id);
				groups.set(scope, group);
			}
			for (const [scope, { channel, owners, displaced }] of groups) {
				if (owners.length !== 1 || !displaced.length) continue;
				const projectId = owners[0];
				const threads = trx.selectFrom("thread").select("thread.id").where("channelId", "=", channel).where("kind", "in", ["issue", "pull"]).where("projectId", "in", displaced).where((eb) => eb(eb.fn("instr", ["refId", eb.val(`${scope}:`)]), "=", 1)).where((eb) => eb.not(eb.exists(eb.selectFrom("ticket_thread").select("threadId").whereRef("threadId", "=", "thread.id"))));
				await trx.updateTable("inbox").set({ projectId }).where("threadId", "in", threads).where("projectId", "in", displaced).where("type", "in", [storedRole.manager, storedRole.orchestrator]).where("origin", "=", "channel").where("kind", "=", "trigger").where("ticketId", "is", null).where("status", "=", "pending").where("readAt", "is", null).execute();
				await trx.updateTable("thread").set({ projectId }).where("id", "in", threads).execute();
			}
		});
	}
	/**
	* 同一 remoteUrl 只留一行启用项目，其余置 0：派工 worktree 也是宿主工作区，同步会给它 upsert 出同仓库的第二行，
	* 两行都启用时渠道就再也解析不出唯一项目。保留顺序确定 —— 同步前已启用的行优先，同等条件下 createdAt、id 最早的一行。
	*/
	async keepSingleEnabledPerRemote(previouslyEnabledIds, updatedAt) {
		const enabled = await this.db.selectFrom("project").selectAll().where("enabled", "=", 1).orderBy("createdAt").orderBy("id").execute();
		const preferred = new Set(previouslyEnabledIds);
		const keep = /* @__PURE__ */ new Map();
		for (const row of enabled) {
			const remote = row.remoteUrl?.trim();
			if (!remote) continue;
			const current = keep.get(remote);
			if (!current || !preferred.has(current.id) && preferred.has(row.id)) keep.set(remote, row);
		}
		const disabled = enabled.filter((row) => row.remoteUrl?.trim() && keep.get(row.remoteUrl.trim()).id !== row.id).map((row) => row.id);
		if (!disabled.length) return;
		await this.db.updateTable("project").set({
			enabled: 0,
			updatedAt
		}).where("id", "in", disabled).execute();
	}
	async upsertWorkspace(value, updatedAt) {
		const hasRemote = Boolean(value.remoteUrl?.trim());
		const existing = await this.findByWorkspace(value.workspaceId);
		const remoteUrl = !hasRemote ? null : existing?.remoteUrl?.trim() ? existing.remoteUrl : value.remoteUrl;
		return this.db.insertInto("project").values({
			...value,
			remoteUrl,
			enabled: hasRemote ? 1 : 0,
			orchestratorSessionId: null,
			createdAt: updatedAt,
			updatedAt
		}).onConflict((oc) => oc.column("workspaceId").doUpdateSet({
			name: value.name,
			directory: value.directory,
			remoteUrl,
			...!hasRemote ? { enabled: 0 } : {},
			updatedAt
		})).returningAll().executeTakeFirstOrThrow();
	}
};
// src/database/models/reference.ts
var Reference = class extends Model {
	constructor(db) {
		super(db, "trigger", "id");
	}
	async listCandidates(afterTrigger, afterMail) {
		const cursor = sql`rowid`;
		const [threads, triggers, projects, workers, supervisors, assignments, mail, pending] = await Promise.all([
			this.db.selectFrom("thread").select([
				"id",
				"kind",
				"channelId",
				"refId"
			]).execute(),
			this.db.selectFrom("trigger").innerJoin("trigger_thread", (join) => join.onRef("trigger_thread.triggerId", "=", "trigger.id").on("trigger_thread.relation", "=", "primary")).select([
				"trigger.id as id",
				"trigger_thread.threadId as threadId",
				"trigger.ref as ref",
				sql`trigger.rowid`.as("cursor")
			]).where(sql`trigger.rowid`, ">", afterTrigger).execute(),
			this.db.selectFrom("project").select(["id", "orchestratorSessionId"]).execute(),
			this.db.selectFrom("worker").innerJoin("ticket", "ticket.id", "worker.ticketId").select(["worker.id", "ticket.projectId"]).execute(),
			this.db.selectFrom("supervisor").select(["id", "sessionId"]).execute(),
			this.db.selectFrom("supervisor_ticket").innerJoin("ticket", "ticket.id", "supervisor_ticket.ticketId").select(["supervisorId", "projectId"]).execute(),
			this.db.selectFrom("inbox").select(["id", cursor.as("cursor")]).where(cursor, ">", afterMail).execute(),
			this.db.selectFrom("inbox").select([
				"id",
				"type",
				"kind",
				"status",
				"deliveryState",
				"nextRetryAt",
				"projectId",
				"supervisorId"
			]).where("status", "=", "pending").execute()
		]);
		return {
			threads,
			triggers,
			projects,
			workers,
			supervisors,
			assignments,
			mail,
			pending
		};
	}
};
// src/database/models/source-admin.ts
var SourceAdmin = class {
	db;
	constructor(db) {
		this.db = db;
	}
	async listByChannel(channelId) {
		return this.db.selectFrom("source_admin").selectAll().where("channelId", "=", channelId).orderBy("identity").execute();
	}
	async listAll() {
		return this.db.selectFrom("source_admin").selectAll().orderBy("channelId").orderBy("identity").execute();
	}
	async listEnabledIdentities(channelId) {
		return (await this.db.selectFrom("source_admin").select("identity").where("channelId", "=", channelId).where("enabled", "=", 1).orderBy("identity").execute()).map((row) => row.identity);
	}
	async find(channelId, identity) {
		return this.db.selectFrom("source_admin").selectAll().where("channelId", "=", channelId).where("identity", "=", identity).executeTakeFirst();
	}
	async replaceChannel(channelId, entries, at) {
		await this.db.transaction().execute(async (trx) => {
			const existing = await trx.selectFrom("source_admin").selectAll().where("channelId", "=", channelId).execute();
			const existingBy = new Map(existing.map((row) => [row.identity, row]));
			const desired = new Set(entries.map((entry) => entry.identity));
			for (const row of existing) if (!desired.has(row.identity)) await trx.deleteFrom("source_admin").where("id", "=", row.id).execute();
			for (const entry of entries) {
				const current = existingBy.get(entry.identity);
				if (current) {
					if (current.name !== entry.name || current.enabled !== 1) await trx.updateTable("source_admin").set({
						name: entry.name,
						enabled: 1
					}).where("id", "=", current.id).execute();
					continue;
				}
				await trx.insertInto("source_admin").values({
					id: `${channelId}:${entry.identity}`,
					channelId,
					identity: entry.identity,
					name: entry.name,
					enabled: 1,
					createdAt: at
				}).execute();
			}
		});
	}
	async importLegacy(channelId, names, at) {
		const imported = [];
		const skipped = [];
		await this.db.transaction().execute(async (trx) => {
			const existing = await trx.selectFrom("source_admin").select("identity").where("channelId", "=", channelId).execute();
			const seen = new Set(existing.map((row) => row.identity));
			for (const raw of names) {
				const name = raw.trim();
				const identity = normalizeIdentity(name);
				if (!name || !identity || seen.has(identity)) {
					if (name) skipped.push(name);
					continue;
				}
				seen.add(identity);
				await trx.insertInto("source_admin").values({
					id: `${channelId}:${identity}`,
					channelId,
					identity,
					name,
					enabled: 1,
					createdAt: at
				}).execute();
				imported.push(name);
			}
		});
		return {
			imported,
			skipped
		};
	}
};
function normalizeIdentity(value) {
	return value.trim().toLowerCase();
}
// src/database/models/source-state.ts
/**
* 渠道读到哪了：每个需要增量读取的目标一行。
*
* 主键是 `(channelId, name)`，所以不套 `Model` —— 它的按主键操作
* 只接受单个值，用在这里会误删同渠道的其它游标。
*/
var SourceState = class {
	db;
	constructor(db) {
		this.db = db;
	}
	/** 读一个游标；没读过时为空。 */
	async find(channelId, name) {
		return this.db.selectFrom("source_state").selectAll().where("channelId", "=", channelId).where("name", "=", name).executeTakeFirst();
	}
	/** 某渠道的全部游标。 */
	async listByChannel(channelId) {
		return this.db.selectFrom("source_state").selectAll().where("channelId", "=", channelId).orderBy("name").execute();
	}
	/** 按名字后缀取跨渠道状态，例如每个项目最近一次采集结果。 */
	async listBySuffix(suffix) {
		return this.db.selectFrom("source_state").selectAll().where("name", "like", `%:${suffix}`).execute();
	}
	/** 推进游标；不存在则插入。 */
	async set(channelId, name, value, updatedAt) {
		await this.db.insertInto("source_state").values({
			channelId,
			name,
			value,
			updatedAt
		}).onConflict((oc) => oc.columns(["channelId", "name"]).doUpdateSet({
			value,
			updatedAt
		})).execute();
	}
	/** 删一个游标，例如话题已不再会被读取。 */
	async remove(channelId, name) {
		await this.db.deleteFrom("source_state").where("channelId", "=", channelId).where("name", "=", name).execute();
	}
	/**
	* 仓库改名后把旧作用域的游标整体搬到新作用域。
	* 不搬的话采集会从「此刻」重新开始，改名瞬间未采集的增量就永久丢了。
	*/
	async renameScope(channelId, from, to, updatedAt) {
		for (const row of await this.listByChannel(channelId)) {
			if (!row.name.startsWith(`${from}:`)) continue;
			const name = `${to}:${row.name.slice(from.length + 1)}`;
			if (await this.find(channelId, name)) continue;
			await this.set(channelId, name, row.value, updatedAt);
			await this.remove(channelId, row.name);
		}
	}
};
// src/database/models/supervisor.ts
var Supervisor = class extends Model {
	constructor(db) {
		super(db, "supervisor", "id");
	}
	async listActive() {
		return this.db.selectFrom("supervisor").selectAll().where("status", "=", "active").orderBy("createdAt").execute();
	}
	async listByStatus(status) {
		return this.db.selectFrom("supervisor").selectAll().where("status", "=", status).orderBy("createdAt").execute();
	}
	async attachSession(id, sessionId) {
		await this.db.updateTable("supervisor").set({ sessionId }).where("id", "=", id).execute();
	}
	async close(id, closedAt) {
		await this.db.updateTable("supervisor").set({
			status: "closed",
			closedAt
		}).where("id", "=", id).execute();
	}
	async findById(id) {
		return this.db.selectFrom("supervisor").selectAll().where("id", "=", id).executeTakeFirst();
	}
	async findBySession(sessionId) {
		const rows = await this.db.selectFrom("supervisor").selectAll().where("sessionId", "=", sessionId).limit(2).execute();
		if (rows.length > 1) throw new Error("session_binding_conflict");
		return rows[0];
	}
};
// src/database/models/supervisor-ticket.ts
var SupervisorTicket = class {
	db;
	constructor(db) {
		this.db = db;
	}
	async listBySupervisor(supervisorId) {
		return this.db.selectFrom("supervisor_ticket").selectAll().where("supervisorId", "=", supervisorId).orderBy("createdAt").execute();
	}
	async listByTicket(ticketId) {
		return this.db.selectFrom("supervisor_ticket").selectAll().where("ticketId", "=", ticketId).execute();
	}
	async link(supervisorId, ticketId, createdAt) {
		await this.db.insertInto("supervisor_ticket").values({
			supervisorId,
			ticketId,
			createdAt
		}).onConflict((oc) => oc.columns(["supervisorId", "ticketId"]).doNothing()).execute();
	}
	async unlink(supervisorId, ticketId) {
		await this.db.deleteFrom("supervisor_ticket").where("supervisorId", "=", supervisorId).where("ticketId", "=", ticketId).execute();
	}
	async listAll() {
		return this.db.selectFrom("supervisor_ticket").selectAll().orderBy("createdAt").execute();
	}
};
// src/database/models/thread.ts
var Thread = class extends Model {
	constructor(db) {
		super(db, "thread", "id");
	}
	async findByRef(channelId, refId) {
		return this.db.selectFrom("thread").selectAll().where("channelId", "=", channelId).where("refId", "=", refId).executeTakeFirst();
	}
	async listRecent(limit = 50) {
		return this.db.selectFrom("thread").selectAll().orderBy("updatedAt", "desc").limit(limit).execute();
	}
	async listByIds(ids) {
		if (!ids.length) return [];
		return this.db.selectFrom("thread").selectAll().where("id", "in", [...ids]).orderBy("id").execute();
	}
	async touch(id, updatedAt) {
		await this.db.updateTable("thread").set({ updatedAt }).where("id", "=", id).execute();
	}
	/** 只补标题：采集侧新建的占位标题由第一次读到远程详情时替换，不动 updatedAt 的轮询判据。 */
	async setTitle(id, title) {
		await this.db.updateTable("thread").set({ title }).where("id", "=", id).execute();
	}
	async claim(id, projectId, triagedAt) {
		await this.db.updateTable("thread").set({
			projectId,
			triage: "claimed",
			triagedAt
		}).where("id", "=", id).execute();
	}
	/** 采集侧按仓库补归属：只填还没有归属的话题，不覆盖主编排已经写下的结论。 */
	async bindProject(id, projectId) {
		await this.db.updateTable("thread").set({ projectId }).where("id", "=", id).where("projectId", "is", null).execute();
	}
	async ignore(id, triagedAt) {
		await this.db.updateTable("thread").set({
			triage: "ignored",
			triagedAt
		}).where("id", "=", id).execute();
	}
	async findById(id) {
		return this.db.selectFrom("thread").selectAll().where("id", "=", id).executeTakeFirst();
	}
	async record(value) {
		await this.db.insertInto("thread").values(value).onConflict((oc) => oc.column("id").doUpdateSet({
			kind: value.kind,
			title: value.title,
			url: value.url,
			updatedAt: value.updatedAt
		})).execute();
		return await this.findById(value.id);
	}
	/** 占位话题只在缺失时登记：采集侧已经写下的事实不能被推导出来的占位元数据覆盖。 */
	async recordPlaceholder(value) {
		await this.db.insertInto("thread").values(value).onConflict((oc) => oc.column("id").doNothing()).execute();
	}
	async listByChannel(channelId) {
		return this.db.selectFrom("thread").selectAll().where("channelId", "=", channelId).orderBy("id").execute();
	}
	async listUnbound(channelId) {
		return this.db.selectFrom("thread").selectAll().where("channelId", "=", channelId).where("projectId", "is", null).orderBy("id").execute();
	}
};
// src/database/models/ticket-authorization.ts
var TicketAuthorization = class {
	db;
	constructor(db) {
		this.db = db;
	}
	async listByTicket(ticketId) {
		return this.db.selectFrom("ticket_authorization").selectAll().where("ticketId", "=", ticketId).orderBy("createdAt").orderBy("id").execute();
	}
	async findById(id) {
		return this.db.selectFrom("ticket_authorization").selectAll().where("id", "=", id).executeTakeFirst();
	}
	async latest(ticketId) {
		return this.db.selectFrom("ticket_authorization").selectAll().where("ticketId", "=", ticketId).orderBy("createdAt", "desc").orderBy("id", "desc").executeTakeFirst();
	}
	async latestGrant(ticketId) {
		return this.db.selectFrom("ticket_authorization").selectAll().where("ticketId", "=", ticketId).where("recheckResult", "is", null).orderBy("createdAt", "desc").orderBy("id", "desc").executeTakeFirst();
	}
	async append(value) {
		await this.db.insertInto("ticket_authorization").values(value).execute();
		return await this.findById(value.id);
	}
};
// src/database/models/ticket-thread.ts
var TicketThread = class {
	db;
	constructor(db) {
		this.db = db;
	}
	async issueState(thread) {
		if (thread.kind !== "issue") return null;
		const [snapshot, event] = await Promise.all([this.db.selectFrom("source_state").select(["value", "updatedAt"]).where("channelId", "=", thread.channelId).where("name", "=", `issue-state:${thread.id}`).executeTakeFirst(), this.db.selectFrom("trigger").innerJoin("trigger_thread", (join) => join.onRef("trigger_thread.triggerId", "=", "trigger.id").on("trigger_thread.relation", "=", "primary")).select(["trigger.kind as kind", "trigger.at as at"]).where("trigger_thread.threadId", "=", thread.id).where("trigger.kind", "in", ["open", "close"]).orderBy("trigger.at", "desc").orderBy("trigger.id", "desc").executeTakeFirst()]);
		if (event && (!snapshot || Date.parse(event.at) > Date.parse(snapshot.updatedAt))) return event.kind === "open" ? "open" : "closed";
		const state = snapshot && JSON.parse(snapshot.value);
		return state === "open" || state === "closed" ? state : null;
	}
	async listByTicket(ticketId) {
		return this.db.selectFrom("ticket_thread").selectAll().where("ticketId", "=", ticketId).orderBy("createdAt").execute();
	}
	async listByThread(threadId) {
		return this.db.selectFrom("ticket_thread").selectAll().where("threadId", "=", threadId).orderBy("createdAt").execute();
	}
	async findRelation(ticketId, threadId) {
		return (await this.db.selectFrom("ticket_thread").select("relation").where("ticketId", "=", ticketId).where("threadId", "=", threadId).executeTakeFirst())?.relation;
	}
	async setRelation(ticketId, threadId, relation) {
		await this.db.updateTable("ticket_thread").set({ relation }).where("ticketId", "=", ticketId).where("threadId", "=", threadId).execute();
	}
	/**
	* 话题的订阅票及其状态。
	*
	* 人叫停的票订阅是死的：人收回了授权，那里既收不到消息也不会被唤醒。
	* 判断一条话题还有没有活票跟着只看这一列 —— 只剩已取消的票时，话题等于没有票跟着。
	*/
	async listFollowers(threadId) {
		return this.db.selectFrom("ticket_thread").innerJoin("ticket", "ticket.id", "ticket_thread.ticketId").select(["ticket_thread.ticketId", "ticket.status"]).where("ticket_thread.threadId", "=", threadId).where("ticket_thread.relation", "!=", "context").orderBy("ticket_thread.createdAt").execute();
	}
	async listTicketIds(threadId) {
		return (await this.db.selectFrom("ticket_thread").select("ticketId").where("threadId", "=", threadId).where("relation", "!=", "context").orderBy("createdAt").execute()).map((row) => row.ticketId);
	}
	async link(ticketId, threadId, createdAt, relation) {
		const run = async (trx) => {
			const existing = await trx.selectFrom("ticket_thread").select(["relation"]).where("ticketId", "=", ticketId).where("threadId", "=", threadId).executeTakeFirst();
			if (!existing) {
				const resolved = relation ?? (await trx.selectFrom("ticket_thread").select("threadId").where("ticketId", "=", ticketId).executeTakeFirst() ? "followed" : "source");
				await trx.insertInto("ticket_thread").values({
					ticketId,
					threadId,
					relation: resolved,
					createdAt
				}).execute();
				return true;
			}
			const nextRelation = relation ?? "followed";
			if (existing.relation === "context" && nextRelation !== "context") {
				await trx.updateTable("ticket_thread").set({ relation: nextRelation }).where("ticketId", "=", ticketId).where("threadId", "=", threadId).execute();
				return true;
			}
			return false;
		};
		return this.db.isTransaction ? run(this.db) : this.db.transaction().execute(run);
	}
	async unlink(ticketId, threadId) {
		await this.db.deleteFrom("ticket_thread").where("ticketId", "=", ticketId).where("threadId", "=", threadId).execute();
	}
	async listAll() {
		return this.db.selectFrom("ticket_thread").selectAll().orderBy("createdAt").execute();
	}
};
// src/database/models/trigger-route.ts
const CLOSED = [
	"done",
	"completed",
	"cancelled"
];
const RELATIONS = [
	"source",
	"followed",
	"context"
];
const ROLES = [
	"follow",
	"revive",
	"attach"
];
function uniqueOwners(rows) {
	const owners = /* @__PURE__ */ new Map();
	for (const row of rows) {
		const current = owners.get(row.ticketId);
		if (current) {
			current.read ||= row.readAt !== null;
			current.claimed ||= row.claimedAt !== null;
		} else owners.set(row.ticketId, {
			ticketId: row.ticketId,
			read: row.readAt !== null,
			claimed: row.claimedAt !== null
		});
	}
	return [...owners.values()];
}
var TriggerRoute = class TriggerRoute {
	db;
	constructor(db) {
		this.db = db;
	}
	inTransaction(operation) {
		return this.db.isTransaction ? operation(this.db) : this.db.transaction().execute(operation);
	}
	async route(triggerId) {
		return this.db.selectFrom("trigger_route").selectAll().where("triggerId", "=", triggerId).executeTakeFirst();
	}
	async listFanout(triggerId) {
		return this.db.selectFrom("trigger_fanout").selectAll().where("triggerId", "=", triggerId).orderBy("createdAt").orderBy("ticketId").execute();
	}
	async listHandbacks(triggerId) {
		return this.db.selectFrom("trigger_handback").selectAll().where("triggerId", "=", triggerId).orderBy("at").orderBy("ticketId").execute();
	}
	async fanout(triggerId, ticketId) {
		return this.db.selectFrom("trigger_fanout").selectAll().where("triggerId", "=", triggerId).where("ticketId", "=", ticketId).executeTakeFirst();
	}
	async handbackOf(triggerId, ticketId) {
		return this.db.selectFrom("trigger_handback").selectAll().where("triggerId", "=", triggerId).where("ticketId", "=", ticketId).executeTakeFirst();
	}
	async relationOf(triggerId, ticketId) {
		const row = await this.db.selectFrom("trigger").leftJoin("trigger_thread", (join) => join.onRef("trigger_thread.triggerId", "=", "trigger.id").on("trigger_thread.relation", "=", "primary")).leftJoin("trigger_fanout", (join) => join.onRef("trigger_fanout.triggerId", "=", "trigger.id").on("trigger_fanout.ticketId", "=", ticketId)).leftJoin("ticket_thread", (join) => join.onRef("ticket_thread.threadId", "=", "trigger_thread.threadId").on("ticket_thread.ticketId", "=", ticketId)).select(["trigger_fanout.relation as fanoutRelation", "ticket_thread.relation as threadRelation"]).where("trigger.id", "=", triggerId).executeTakeFirst();
		return row?.fanoutRelation ?? row?.threadRelation ?? void 0;
	}
	async relationFor(trx, triggerId, ticketId) {
		return (await trx.selectFrom("trigger").leftJoin("trigger_thread", (join) => join.onRef("trigger_thread.triggerId", "=", "trigger.id").on("trigger_thread.relation", "=", "primary")).leftJoin("ticket_thread", (join) => join.onRef("ticket_thread.threadId", "=", "trigger_thread.threadId").on("ticket_thread.ticketId", "=", ticketId)).select("ticket_thread.relation as relation").where("trigger.id", "=", triggerId).executeTakeFirst())?.relation ?? "followed";
	}
	async load(trx, triggerId) {
		const route = await trx.selectFrom("trigger_route").selectAll().where("triggerId", "=", triggerId).executeTakeFirst();
		if (!route) return void 0;
		const [fanouts, handbacks] = await Promise.all([trx.selectFrom("trigger_fanout").selectAll().where("triggerId", "=", triggerId).orderBy("createdAt").orderBy("ticketId").execute(), trx.selectFrom("trigger_handback").selectAll().where("triggerId", "=", triggerId).orderBy("at").orderBy("ticketId").execute()]);
		return stateOf(route, fanouts, handbacks);
	}
	async find(triggerIdOrChannel, maybeTriggerId) {
		const triggerId = maybeTriggerId ?? triggerIdOrChannel;
		return this.inTransaction((trx) => this.load(trx, triggerId));
	}
	async ensureRoute(trx, triggerId, at) {
		await trx.insertInto("trigger_route").values({
			triggerId,
			requeuedAt: null,
			createdAt: at
		}).onConflict((oc) => oc.doNothing()).execute();
	}
	async ensureFanout(triggerId, entries, at) {
		return this.inTransaction(async (trx) => {
			if (await trx.selectFrom("trigger_route").select("triggerId").where("triggerId", "=", triggerId).executeTakeFirst()) return await new TriggerRoute(trx).load(trx, triggerId);
			await this.ensureRoute(trx, triggerId, at);
			const unique = /* @__PURE__ */ new Map();
			for (const entry of entries) {
				if (unique.has(entry.ticketId)) continue;
				unique.set(entry.ticketId, {
					role: entry.role ?? "follow",
					relation: entry.relation ?? await this.relationFor(trx, triggerId, entry.ticketId)
				});
			}
			for (const [ticketId, value] of unique) await trx.insertInto("trigger_fanout").values({
				triggerId,
				ticketId,
				role: value.role,
				relation: value.relation,
				createdAt: at
			}).onConflict((oc) => oc.columns(["triggerId", "ticketId"]).doNothing()).execute();
			return await new TriggerRoute(trx).load(trx, triggerId);
		});
	}
	async ensure(triggerId, entries, at) {
		if (await this.db.selectFrom("trigger_route").select("triggerId").where("triggerId", "=", triggerId).executeTakeFirst()) return { created: false };
		await this.ensureFanout(triggerId, entries.map((entry) => ({
			...entry,
			role: "follow"
		})), at);
		return { created: true };
	}
	async recordHandback(triggerId, ticketId, reason, at) {
		return this.inTransaction(async (trx) => {
			await this.ensureRoute(trx, triggerId, at);
			const inserted = await trx.insertInto("trigger_handback").values({
				triggerId,
				ticketId,
				reason,
				at
			}).onConflict((oc) => oc.doNothing()).returning("ticketId").executeTakeFirst();
			const state = await new TriggerRoute(trx).load(trx, triggerId);
			return {
				...state ? { state } : {},
				added: inserted !== void 0
			};
		});
	}
	async handback(triggerId, ticketId, reason, at) {
		return { added: (await this.recordHandback(triggerId, ticketId, reason, at)).added };
	}
	async markRequeued(triggerId, at) {
		return this.inTransaction(async (trx) => {
			await this.ensureRoute(trx, triggerId, at);
			const result = await trx.updateTable("trigger_route").set({ requeuedAt: at }).where("triggerId", "=", triggerId).where("requeuedAt", "is", null).executeTakeFirst();
			return Number(result.numUpdatedRows ?? 0) > 0;
		});
	}
	async reattach(triggerId, ticketId, roleOrRelation, at) {
		return this.inTransaction(async (trx) => {
			const relation = RELATIONS.includes(roleOrRelation) ? roleOrRelation : await this.relationFor(trx, triggerId, ticketId);
			const role = ROLES.includes(roleOrRelation) ? roleOrRelation : "attach";
			await this.ensureRoute(trx, triggerId, at);
			await trx.insertInto("trigger_fanout").values({
				triggerId,
				ticketId,
				role,
				relation,
				createdAt: at
			}).onConflict((oc) => oc.columns(["triggerId", "ticketId"]).doUpdateSet({
				role,
				relation
			})).execute();
			await trx.deleteFrom("trigger_handback").where("triggerId", "=", triggerId).where("ticketId", "=", ticketId).execute();
			await trx.updateTable("trigger_route").set({ requeuedAt: null }).where("triggerId", "=", triggerId).execute();
			return await new TriggerRoute(trx).load(trx, triggerId);
		});
	}
	async listStates(triggerIds) {
		const routes = [];
		const fanouts = [];
		const handbacks = [];
		for (let index = 0; index < [...new Set(triggerIds)].length; index += 400) {
			const chunk = [...new Set(triggerIds)].slice(index, index + 400);
			routes.push(...await this.db.selectFrom("trigger_route").selectAll().where("triggerId", "in", chunk).execute());
			fanouts.push(...await this.db.selectFrom("trigger_fanout").selectAll().where("triggerId", "in", chunk).orderBy("createdAt").orderBy("ticketId").execute());
			handbacks.push(...await this.db.selectFrom("trigger_handback").selectAll().where("triggerId", "in", chunk).orderBy("at").orderBy("ticketId").execute());
		}
		const fanoutsByTrigger = groupByTrigger(fanouts);
		const handbacksByTrigger = groupByTrigger(handbacks);
		return new Map(routes.map((route) => [route.triggerId, stateOf(route, fanoutsByTrigger.get(route.triggerId) ?? [], handbacksByTrigger.get(route.triggerId) ?? [])]));
	}
	async owners(triggerId) {
		return uniqueOwners((await this.db.selectFrom("inbox").innerJoin("trigger", "trigger.id", "inbox.triggerId").leftJoin("trigger_thread", (join) => join.onRef("trigger_thread.triggerId", "=", "inbox.triggerId").on("trigger_thread.relation", "=", "primary")).leftJoin("trigger_fanout", (join) => join.onRef("trigger_fanout.triggerId", "=", "inbox.triggerId").onRef("trigger_fanout.ticketId", "=", "inbox.ticketId")).leftJoin("ticket_thread", (join) => join.onRef("ticket_thread.ticketId", "=", "inbox.ticketId").onRef("ticket_thread.threadId", "=", "trigger_thread.threadId")).innerJoin("ticket", "ticket.id", "inbox.ticketId").select([
			"inbox.ticketId",
			"inbox.readAt",
			"inbox.claimedAt"
		]).where("inbox.triggerId", "=", triggerId).where("inbox.kind", "=", "trigger").where("inbox.ticketId", "is not", null).where("inbox.status", "=", "pending").where("inbox.releasedAt", "is", null).where("ticket.status", "not in", [...CLOSED]).where((eb) => eb.or([eb("trigger_fanout.relation", "in", ["source", "followed"]), eb.and([eb("trigger_fanout.relation", "is", null), eb.or([eb("ticket_thread.relation", "in", ["source", "followed"]), eb("ticket_thread.relation", "is", null)])])])).where((eb) => eb.not(eb.exists(eb.selectFrom("trigger_handback").select("trigger_handback.triggerId").whereRef("trigger_handback.triggerId", "=", "inbox.triggerId").whereRef("trigger_handback.ticketId", "=", "inbox.ticketId")))).execute()).map((row) => ({
			ticketId: row.ticketId,
			readAt: row.readAt,
			claimedAt: row.claimedAt
		})));
	}
	async claim(ticketId, triggerId, at) {
		return this.inTransaction(async (trx) => {
			const model = new TriggerRoute(trx);
			const fanout = await trx.selectFrom("trigger_fanout").selectAll().where("triggerId", "=", triggerId).where("ticketId", "=", ticketId).executeTakeFirst();
			if (!fanout || fanout.relation === "context") return {
				claimed: false,
				reason: "not_owned",
				released: [],
				owners: await model.owners(triggerId)
			};
			const ticket = await trx.selectFrom("ticket").selectAll().where("id", "=", ticketId).executeTakeFirst();
			if (!ticket || CLOSED.includes(ticket.status)) return {
				claimed: false,
				reason: "closed",
				released: [],
				owners: await model.owners(triggerId)
			};
			if (await trx.selectFrom("trigger_handback").select("ticketId").where("triggerId", "=", triggerId).where("ticketId", "=", ticketId).executeTakeFirst()) return {
				claimed: false,
				reason: "handed_back",
				released: [],
				owners: await model.owners(triggerId)
			};
			const row = await trx.selectFrom("inbox").selectAll().where("triggerId", "=", triggerId).where("ticketId", "=", ticketId).where("kind", "=", "trigger").orderBy("createdAt", "desc").executeTakeFirst();
			if (!row) return {
				claimed: false,
				reason: "not_delivered",
				released: [],
				owners: await model.owners(triggerId)
			};
			if (row.releasedAt) {
				const owners = await model.owners(triggerId);
				return {
					claimed: false,
					reason: "released",
					...owners[0] ? { ownerTicketId: owners[0].ticketId } : {},
					released: [],
					owners
				};
			}
			if (row.status === "done" || row.status === "cancelled") return {
				claimed: false,
				reason: "done",
				released: [],
				owners: await model.owners(triggerId)
			};
			if (row.claimedAt) return {
				claimed: true,
				already: true,
				released: [],
				owners: await model.owners(triggerId)
			};
			const otherClaim = await trx.selectFrom("inbox").select(["ticketId"]).where("triggerId", "=", triggerId).where("ticketId", "!=", ticketId).where("kind", "=", "trigger").where("status", "=", "pending").where("releasedAt", "is", null).where("claimedAt", "is not", null).executeTakeFirst();
			if (otherClaim?.ticketId) {
				await trx.updateTable("inbox").set({
					status: "done",
					doneAt: at,
					releasedAt: at,
					releaseReason: `claimed_by_other:${otherClaim.ticketId}`,
					releasedTo: `ticket:${otherClaim.ticketId}`,
					nextRetryAt: null,
					deliveryError: null
				}).where("id", "=", row.id).execute();
				return {
					claimed: false,
					reason: "owned_by",
					ownerTicketId: otherClaim.ticketId,
					released: [otherClaim.ticketId],
					owners: await model.owners(triggerId)
				};
			}
			await trx.updateTable("inbox").set({ claimedAt: at }).where("id", "=", row.id).execute();
			const otherRows = await trx.selectFrom("inbox").innerJoin("trigger_fanout", (join) => join.onRef("trigger_fanout.triggerId", "=", "inbox.triggerId").onRef("trigger_fanout.ticketId", "=", "inbox.ticketId")).select(["inbox.id", "inbox.ticketId"]).where("inbox.triggerId", "=", triggerId).where("inbox.ticketId", "!=", ticketId).where("inbox.kind", "=", "trigger").where("inbox.status", "=", "pending").where("inbox.releasedAt", "is", null).where("trigger_fanout.relation", "in", ["source", "followed"]).execute();
			for (const other of otherRows) await trx.updateTable("inbox").set({
				status: "done",
				doneAt: at,
				releasedAt: at,
				releaseReason: `claimed_by_other:${ticketId}`,
				releasedTo: `ticket:${ticketId}`,
				nextRetryAt: null,
				deliveryError: null
			}).where("id", "=", other.id).execute();
			return {
				claimed: true,
				released: [...new Set(otherRows.map((other) => other.ticketId))],
				owners: await model.owners(triggerId)
			};
		});
	}
	async claimPendingForTicket(ticketId, at) {
		return this.inTransaction(async (trx) => {
			const rows = await trx.selectFrom("inbox").innerJoin("trigger_fanout", (join) => join.onRef("trigger_fanout.triggerId", "=", "inbox.triggerId").onRef("trigger_fanout.ticketId", "=", "inbox.ticketId")).select(["inbox.triggerId"]).where("inbox.ticketId", "=", ticketId).where("inbox.kind", "=", "trigger").where("inbox.triggerId", "is not", null).where("inbox.status", "=", "pending").where("inbox.releasedAt", "is", null).where("inbox.claimedAt", "is", null).where("trigger_fanout.relation", "in", ["source", "followed"]).execute();
			const model = new TriggerRoute(trx);
			const claimed = [];
			for (const triggerId of new Set(rows.map((row) => row.triggerId))) {
				const result = await model.claim(ticketId, triggerId, at);
				if (result.claimed && !result.already) claimed.push(triggerId);
			}
			return claimed;
		});
	}
	async claimForProject(projectId, triggerId, at) {
		return this.inTransaction(async (trx) => {
			const model = new TriggerRoute(trx);
			const owners = await model.owners(triggerId);
			const candidates = [];
			for (const owner of owners) if ((await trx.selectFrom("ticket").select(["projectId"]).where("id", "=", owner.ticketId).executeTakeFirst())?.projectId === projectId) candidates.push({
				ticketId: owner.ticketId,
				read: owner.read
			});
			if (!candidates.length) return void 0;
			const read = candidates.filter((item) => item.read);
			const picked = candidates.length === 1 ? candidates[0] : read.length === 1 ? read[0] : void 0;
			if (!picked) return void 0;
			return (await model.claim(picked.ticketId, triggerId, at)).claimed ? picked.ticketId : void 0;
		});
	}
	async rowsForTicketRelease(trx, ticketId) {
		return trx.selectFrom("inbox").leftJoin("trigger", "trigger.id", "inbox.triggerId").leftJoin("trigger_thread", (join) => join.onRef("trigger_thread.triggerId", "=", "inbox.triggerId").on("trigger_thread.relation", "=", "primary")).leftJoin("trigger_fanout", (join) => join.onRef("trigger_fanout.triggerId", "=", "inbox.triggerId").onRef("trigger_fanout.ticketId", "=", "inbox.ticketId")).leftJoin("ticket_thread", (join) => join.onRef("ticket_thread.ticketId", "=", "inbox.ticketId").onRef("ticket_thread.threadId", "=", "trigger_thread.threadId")).select([
			"inbox.id",
			"inbox.triggerId",
			"inbox.ticketId",
			"inbox.message",
			"inbox.readAt",
			"inbox.claimedAt",
			"trigger_fanout.relation as fanoutRelation",
			"ticket_thread.relation as threadRelation"
		]).where("inbox.ticketId", "=", ticketId).where("inbox.kind", "=", "trigger").where("inbox.triggerId", "is not", null).where("inbox.status", "=", "pending").where("inbox.releasedAt", "is", null).execute();
	}
	async releaseTicket(ticketId, status, at) {
		return this.inTransaction(async (trx) => {
			const rows = await this.rowsForTicketRelease(trx, ticketId);
			const result = {
				released: [],
				retargeted: [],
				requeued: []
			};
			if (!rows.length) return result;
			const full = /* @__PURE__ */ new Map();
			for (const row of rows) {
				const relation = row.fanoutRelation ?? row.threadRelation ?? "followed";
				result.released.push(row.id);
				if (relation === "context") {
					await trx.updateTable("inbox").set({
						status: "done",
						doneAt: at,
						releasedAt: at,
						releaseReason: `ticket_ended:${status}`,
						releasedTo: null,
						nextRetryAt: null,
						deliveryError: null
					}).where("id", "=", row.id).execute();
					continue;
				}
				const settledClaim = row.claimedAt !== null && status !== "cancelled";
				await trx.updateTable("inbox").set({
					status: "done",
					doneAt: at,
					releasedAt: at,
					releaseReason: `ticket_ended:${status}`,
					releasedTo: null,
					nextRetryAt: null,
					deliveryError: null
				}).where("id", "=", row.id).execute();
				if (settledClaim) continue;
				const list = full.get(row.triggerId) ?? [];
				list.push(row);
				full.set(row.triggerId, list);
			}
			const model = new TriggerRoute(trx);
			for (const [triggerId, group] of full) {
				if ((await model.route(triggerId))?.requeuedAt) {
					for (const row of group) await trx.updateTable("inbox").set({ releasedTo: "orchestrator" }).where("id", "=", row.id).execute();
					continue;
				}
				const owners = await model.owners(triggerId);
				if (owners.length) {
					const releasedTo = owners.length === 1 ? owners[0].ticketId : owners.map((owner) => owner.ticketId).join(",");
					for (const row of group) await trx.updateTable("inbox").set({ releasedTo }).where("id", "=", row.id).execute();
					continue;
				}
				const handbacks = await model.listHandbacks(triggerId);
				const note = handbacks.length ? `\n\n相关工单已交回：\n${handbacks.map((item) => `${item.ticketId}：${item.reason}`).join("\n")}` : "";
				for (const row of group) {
					await trx.updateTable("inbox").set({
						type: storedRole.orchestrator,
						status: "pending",
						doneAt: null,
						deliveryState: "queued",
						deliveredAt: null,
						message: note ? `${row.message}${note}` : row.message,
						releasedAt: at,
						releaseReason: `ticket_ended:${status}`,
						releasedTo: "orchestrator",
						nextRetryAt: null,
						deliveryError: null
					}).where("id", "=", row.id).execute();
					result.retargeted.push(row.id);
				}
				await new TriggerRoute(trx).markRequeued(triggerId, at);
				result.requeued.push(triggerId);
			}
			return result;
		});
	}
	async queueReassessment(triggerId, at) {
		return this.inTransaction(async (trx) => {
			const model = new TriggerRoute(trx);
			if ((await model.route(triggerId))?.requeuedAt) return false;
			const trigger = await trx.selectFrom("trigger").selectAll().where("id", "=", triggerId).executeTakeFirst();
			if (!trigger) return false;
			const primary = await trx.selectFrom("trigger_thread").select("threadId").where("triggerId", "=", triggerId).where("relation", "=", "primary").executeTakeFirst();
			const thread = primary ? await trx.selectFrom("thread").selectAll().where("id", "=", primary.threadId).executeTakeFirst() : void 0;
			const reasons = (await model.listHandbacks(triggerId)).map((item) => `${item.ticketId}：${item.reason}`).join("\n");
			await new Inbox(trx).enqueue({
				id: `${triggerId}:inbox:main:reassess`,
				type: "orchestrator",
				origin: "channel",
				kind: "trigger",
				message: `相关工单都已交回这条消息，请重新评估归属：\n${reasons}\n\n原消息：\n${trigger.text}`,
				title: thread?.title ?? null,
				projectId: thread?.projectId ?? null,
				ticketId: null,
				triggerId,
				threadId: primary?.threadId ?? null
			});
			await model.markRequeued(triggerId, at);
			return true;
		});
	}
};
function groupByTrigger(rows) {
	const grouped = /* @__PURE__ */ new Map();
	for (const row of rows) {
		const list = grouped.get(row.triggerId);
		if (list) list.push(row);
		else grouped.set(row.triggerId, [row]);
	}
	return grouped;
}
function stateOf(route, fanouts, handbacks) {
	const entries = fanouts.map((row) => ({
		ticketId: row.ticketId,
		role: row.role,
		relation: row.relation,
		createdAt: row.createdAt
	}));
	const compact = entries.map(({ ticketId, role, createdAt }) => ({
		ticketId,
		role,
		createdAt
	}));
	return {
		triggerId: route.triggerId,
		fanout: fanouts.map((row) => row.ticketId),
		fanouts: compact,
		entries,
		handbacks: handbacks.map((row) => ({
			ticketId: row.ticketId,
			reason: row.reason,
			at: row.at
		})),
		requeued: route.requeuedAt !== null,
		requeuedAt: route.requeuedAt,
		createdAt: route.createdAt,
		at: route.createdAt
	};
}
// src/utils/display.ts
const HEX32_MENTION_RE = /<@!?[0-9a-f]{32}>/gi;
const ROBOT_ID_RE = /^ROBOT\d+\.\d+_/;
const HEX32_RE = /^[0-9a-f]{32}$/i;
const GIT_SHA_RE = /^[0-9a-f]{40}$/i;
const FEISHU_ID_RE = /^(?:oc|ou|om|on|cli)_[a-z0-9]{12,}$/i;
const INTERNAL_PREFIX_RE = /^(github|gitlab|qq|feishu|wechat|ds-bot):/i;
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
	return stripQqMentions(title).replace(/\s+/g, " ").replace(/^((?:QQ|飞书|微信|DS Bot)\s*(?:群聊|私聊))\s*([：:])\s*/, (_, prefix, sep) => sep === ":" ? `${prefix}: ` : `${prefix}：`).replace(/^((?:QQ|飞书|微信|DS Bot)\s*(?:群聊|私聊))\s*[：:]\s*$/, "$1").trim() || fallback;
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
	const channel = input.channelId?.trim().toLowerCase() ?? INTERNAL_PREFIX_RE.exec(input.threadId?.trim() ?? "")?.[1]?.toLowerCase() ?? "";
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
	if (input.kind === "chat" || channel === "feishu" || channel === "qq" || channel === "wechat" || channel === "ds-bot") {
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
	"qq": "QQ",
	"feishu": "飞书",
	"wechat": "微信",
	"ds-bot": "DS Bot",
	"github": "GitHub",
	"gitlab": "GitLab"
};
function formatChannelName(channelId) {
	return CHANNEL_LABELS[channelId] ?? channelId;
}
const DELIVERY_CODE_NAMES = /* @__PURE__ */ new Set([
	"interrupted",
	"forbidden",
	"remote_rejected",
	"rate_limited",
	"not_found",
	"not_logged_in",
	"transport_unknown",
	"unknown_repository",
	"gone"
]);
const QQ_GROUP_ACTIVE_MESSAGE = "请群主在 QQ 群机器人资料卡中打开「机器人主动在群聊内发言」开关";
function shortenOpaqueIdentifiers(text) {
	return text.replace(/\b(?:group|c2c|dm|openid):([\w-]{16,})\b/gi, (_, id) => middleEllipsis(id, {
		head: 8,
		tail: 7
	})).replace(/\b[A-F0-9]{24,64}\b/gi, (id) => middleEllipsis(id, {
		head: 8,
		tail: 7
	})).replace(/\bROBOT\d+\.\d+_[\w-]+\b/g, (id) => middleEllipsis(id, {
		head: 12,
		tail: 6
	}));
}
function deliveryChatName(title, chatId) {
	const shortened = shortenOpaqueIdentifiers(sanitizeChatTitle(title ?? "").replace(/^(?:QQ|飞书|微信|DS Bot|钉钉|企业微信)\s*(?:群聊|私聊)\s*[：:]\s*/i, "").replace(/^(?:QQ|飞书|微信|DS Bot|钉钉|企业微信)\s*(?:群聊|私聊)$/i, "").trim());
	if (!shortened || shortened === chatId || isOpaqueIdentifier(shortened)) return "";
	return shortened;
}
function parseDeliveryPrefix(raw) {
	const match = /^([a-z]\w*)(?:\(([^)]*)\))?\s*(\[[^\]]+\])?\s*/i.exec(raw);
	if (!match) return {
		prefix: "",
		rest: raw
	};
	const code = match[1];
	if (!code.includes("_") && !DELIVERY_CODE_NAMES.has(code.toLowerCase())) return {
		prefix: "",
		rest: raw
	};
	const hint = match[2];
	const bracket = match[3];
	return {
		prefix: `${code}${hint !== void 0 ? `(${hint})` : ""}${bracket ?? ""}`,
		rest: raw.slice(match[0].length),
		...bracket ? { platformCode: bracket.slice(1, -1) } : {}
	};
}
function formatDeliveryError(value) {
	const raw = value?.trim();
	if (!raw) return void 0;
	if (/(?:^|\D)40034105(?:\D|$)/.test(raw) || raw.includes("机器人主动在群聊内发言") || raw.includes("群聊主动消息需要群主")) {
		const { prefix, platformCode } = parseDeliveryPrefix(raw);
		const platform = platformCode === "40034105" || /(?:^|\D)40034105(?:\D|$)/.test(raw) ? "40034105" : platformCode;
		let head = prefix;
		if (platform && !head.includes(platform)) head = head ? `${head}[${platform}]` : `[${platform}]`;
		return `${head || "[40034105]"} ${QQ_GROUP_ACTIVE_MESSAGE}`;
	}
	return shortenOpaqueIdentifiers(raw.replace(/\bAPI Error\b\s*(?:\[[^\]]*\])?\s*[:：]?/gi, " ").replace(/\[\s*\/v\d+\/[^\]]*\]\s*[:：]?/gi, " ").replace(/\/v\d+\/[^\s\]，。；;）)]*/gi, " ").replace(/\s+/g, " ").replace(/^[\s:：·,，;；-]+/, "").trim()) || void 0;
}
/** 投递目标的会话描述：失败回报、概览和收件箱都用同一句，别让人再从内部 id 反推是哪个群。 */
function formatDeliveryTarget(input) {
	const channel = formatChannelName(input.channelId);
	if (input.kind === "chat") {
		const target = parseThreadTarget(input);
		if (target.type === "chat") return `${channel} ${target.scope === "direct" ? "私聊" : "群聊"} · ${deliveryChatName(input.title, target.chatId) || middleEllipsis(target.chatId, {
			head: 8,
			tail: 7
		})}`;
		return `${channel} 聊天 · ${shortenOpaqueIdentifiers(input.refId)}`;
	}
	return `${channel} ${input.kind === "chat" ? /^(?:c2c|dm):/i.test(input.refId) ? "私聊" : "群聊" : input.kind === "pull" ? "PR" : input.kind} ${input.refId}`;
}
function legacyStalled(row) {
	return row.status === "stalled";
}
function pendingDeliveryFailed(row) {
	if (row.status !== "pending") return false;
	if (row.deliveryState === "failed") return true;
	return (row.deliveryState === void 0 || row.deliveryState === "none") && Boolean(row.deliveryError) && row.deliveryError !== "publishing";
}
function isDeliveryRetrying(row) {
	return !legacyStalled(row) && pendingDeliveryFailed(row) && Boolean(row.nextRetryAt);
}
function isDeliveryPermanentFailure(row) {
	if (legacyStalled(row)) return row.doneAt == null;
	return pendingDeliveryFailed(row) && !row.nextRetryAt;
}
function isDeliveryFailed(row) {
	return isDeliveryRetrying(row) || isDeliveryPermanentFailure(row);
}
function isBlockedDelivery(row) {
	return !row.deliveryAcknowledged && row.doneAt == null && isDeliveryFailed(row);
}
function inboxDisplayStatus(row) {
	if (legacyStalled(row)) return row.doneAt == null ? "stalled" : "done";
	if (row.status === "pending") return isDeliveryPermanentFailure(row) ? "stalled" : "pending";
	return "done";
}
// src/utils/ticket-state.ts
const CLOSED_STATUS$3 = [
	"done",
	"completed",
	"cancelled"
];
function isTicketClosed(status) {
	return CLOSED_STATUS$3.includes(status);
}
function latestWorker(workers) {
	return [...workers].sort((left, right) => left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id)).at(-1);
}
function deriveTicketState({ ticket, latestWorker: worker, pendingAsk }) {
	return {
		stage: deriveStage(ticket, worker, pendingAsk),
		prepareError: effectivePrepareError(ticket, worker),
		pendingAsk
	};
}
function deriveStage(ticket, worker, pendingAsk) {
	if (ticket.status === "cancelled") return "cancelled";
	if (ticket.status === "done" || ticket.status === "completed") return "ended";
	if (pendingAsk) return "needs_human";
	if (!worker) {
		if (ticket.status === "queued") return "queued";
		if (ticket.status === "running") return "running";
		if (ticket.status === "review") return "review";
		return "ended";
	}
	if (worker.reportState === "failed") return "needs_human";
	if (worker.status === "running") return "running";
	if (worker.status === "queued") return "queued";
	if (worker.reportState === "ready") {
		const reviewablePr = Boolean(ticket.prUrl) && ticket.prState !== "merged" && ticket.prState !== "closed";
		return ticket.status === "review" || reviewablePr ? "review" : "ended";
	}
	if (ticket.status === "review" && worker.endedReason !== "failed") return "review";
	if (worker.endedReason === "failed") return "needs_human";
	return "ended";
}
function effectivePrepareError(ticket, worker) {
	if (!ticket.prepareError || isTicketClosed(ticket.status)) return null;
	if (!worker) return ticket.status === "queued" ? ticket.prepareError : null;
	if (worker.status === "ended" && worker.endedReason !== "failed" && worker.reportState !== "failed") return null;
	return ticket.prepareError;
}
// src/utils/worker-slots.ts
function normalizeWorkerPriority(priority) {
	return priority === "human" ? "human" : "background";
}
function countWorkerSlots(workers) {
	let humanRunning = 0;
	let backgroundRunning = 0;
	for (const worker of workers) if (normalizeWorkerPriority(worker.priority) === "human") humanRunning++;
	else backgroundRunning++;
	return {
		humanRunning,
		backgroundRunning
	};
}
function canStartWorker(priority, counts, limits) {
	if (counts.humanRunning + counts.backgroundRunning >= limits.maxWorkers + limits.humanReservedSlots) return false;
	if (priority === "background" && counts.backgroundRunning >= limits.maxWorkers) return false;
	return true;
}
function sortQueuedWorkers(workers) {
	return [...workers].sort((left, right) => {
		return (normalizeWorkerPriority(left.priority) === "human" ? 0 : 1) - (normalizeWorkerPriority(right.priority) === "human" ? 0 : 1) || left.createdAt.localeCompare(right.createdAt) || (left.id ?? "").localeCompare(right.id ?? "");
	});
}
function workerQueueStatus(limits, running, queuedInput, ticketId) {
	const counts = countWorkerSlots(running);
	const queued = sortQueuedWorkers(queuedInput);
	const index = ticketId ? queued.findIndex((worker) => worker.ticketId === ticketId) : -1;
	return {
		...counts,
		running: counts.humanRunning + counts.backgroundRunning,
		capacity: limits.maxWorkers + limits.humanReservedSlots,
		maxWorkers: limits.maxWorkers,
		humanReservedSlots: limits.humanReservedSlots,
		queued: queued.length,
		position: index >= 0 ? index + 1 : null,
		priority: index >= 0 ? normalizeWorkerPriority(queued[index]?.priority) : null
	};
}
function queuedPositions(queuedInput) {
	const result = /* @__PURE__ */ new Map();
	for (const [index, worker] of sortQueuedWorkers(queuedInput).entries()) if (!result.has(worker.ticketId)) result.set(worker.ticketId, {
		position: index + 1,
		priority: normalizeWorkerPriority(worker.priority)
	});
	return result;
}
// src/database/models/ticket.ts
const CLOSED_STATUS$2 = [
	"done",
	"completed",
	"cancelled"
];
const closedName = (threadId) => `thread_closed:${threadId}`;
let creation$1 = Promise.resolve();
var Ticket = class Ticket extends Model {
	constructor(db) {
		super(db, "ticket", "id");
	}
	async listByProject(projectId, status) {
		const query = this.db.selectFrom("ticket").selectAll().where("projectId", "=", projectId);
		return (status ? query.where("status", "=", status) : query).orderBy("updatedAt", "desc").execute();
	}
	async listOpen() {
		return this.db.selectFrom("ticket").selectAll().where("status", "not in", [...CLOSED_STATUS$2]).orderBy("updatedAt", "desc").execute();
	}
	async countRunning() {
		const row = await this.db.selectFrom("ticket").select(this.db.fn.countAll().as("count")).where("status", "=", "running").executeTakeFirst();
		return Number(row?.count ?? 0);
	}
	async start(id, startedAt, updatedAt) {
		await this.db.updateTable("ticket").set({
			status: "running",
			startedAt,
			updatedAt,
			prepareError: null
		}).where("id", "=", id).where("status", "not in", [...CLOSED_STATUS$2]).where((eb) => eb.or([eb("prState", "is", null), eb("prState", "not in", ["merged", "closed"])])).execute();
	}
	async finish(id, status, endedAt, updatedAt, reason) {
		await this.db.transaction().execute(async (trx) => {
			await trx.updateTable("ticket").set({
				status,
				endedAt,
				updatedAt,
				prepareError: null
			}).where("id", "=", id).execute();
			if (status === "cancelled") {
				await new TriggerRoute(trx).releaseTicket(id, status, endedAt);
				await new Inbox(trx).returnPendingTicket(id, reason ?? "ticket_cancelled", endedAt);
				return;
			}
			await trx.updateTable("inbox").set({
				status: "done",
				doneAt: endedAt
			}).where("ticketId", "=", id).where("kind", "=", "ask").where("status", "=", "pending").execute();
			await new TriggerRoute(trx).releaseTicket(id, status, endedAt);
		});
	}
	/** 按已挂上的变更请求反查票：采集侧靠它把 PR 话题接回票，不再依赖分支名。 */
	async listByPullRequest(projectId, prUrl) {
		return this.db.selectFrom("ticket").selectAll().where("projectId", "=", projectId).where("prUrl", "=", prUrl).execute();
	}
	/** 票是否已经归属某个变更请求：prUrl 或来源话题里的 PR 都算。ready 时据此决定 review 还是 completed。 */
	async hasPullRequest(id) {
		const ticket = await this.findById(id);
		if (!ticket) return false;
		return Boolean(ticket.prUrl) || (await this.ownPullThreads(ticket)).length > 0;
	}
	async setPullRequest(id, prUrl, prState, ciState) {
		await this.db.updateTable("ticket").set({
			prUrl,
			prState,
			ciState
		}).where("id", "=", id).execute();
	}
	/**
	* 认领变更请求：一张票只认一条 PR，一条 PR 也只归一张票。
	*
	* 订阅决定消息投给谁，但「这条 PR 是这张票的活」只由票上的 prUrl 记录。
	* 没有这道唯一性校验，Worker 只是看过别人的 PR 也会把票挂上去，
	* 那条 PR 合并时两张票一起结单，没做的那张就成了静默的成功假象。
	* 写 prUrl 与建订阅在同一笔事务里，不留「只挂上订阅、归属没落」的中间态。
	*/
	async claimPullRequest(ticketId, threadId, prUrl, at) {
		const claim = async (trx) => {
			const ticket = await trx.selectFrom("ticket").selectAll().where("id", "=", ticketId).executeTakeFirst();
			if (!ticket || CLOSED_STATUS$2.includes(ticket.status)) return {
				ok: false,
				reason: "closed"
			};
			if (ticket.prUrl && ticket.prUrl !== prUrl) return {
				ok: false,
				reason: "bound"
			};
			const owner = await trx.selectFrom("ticket").select("id").where("prUrl", "=", prUrl).where("id", "!=", ticketId).where("status", "!=", "cancelled").executeTakeFirst();
			if (owner) return {
				ok: false,
				reason: "owned",
				owner: owner.id
			};
			await new TicketThread(trx).link(ticketId, threadId, at, "followed");
			if (!ticket.prUrl) await trx.updateTable("ticket").set({ prUrl }).where("id", "=", ticketId).execute();
			return { ok: true };
		};
		return this.db.isTransaction ? claim(this.db) : this.db.transaction().execute(claim);
	}
	async setPaused(id, paused, updatedAt) {
		await this.db.updateTable("ticket").set({
			paused: paused ? 1 : 0,
			updatedAt
		}).where("id", "=", id).execute();
	}
	async setPrepareError(id, prepareError, updatedAt, options) {
		let query = this.db.updateTable("ticket").set({
			prepareError,
			updatedAt
		}).where("id", "=", id).where("status", "not in", [...CLOSED_STATUS$2]);
		if (options?.workerId) {
			const workerId = options.workerId;
			query = query.where((eb) => eb.exists(eb.selectFrom("worker").select("worker.id").whereRef("worker.ticketId", "=", "ticket.id").where("worker.id", "=", workerId).where("worker.status", "=", "running")));
		}
		const result = await query.executeTakeFirst();
		return Number(result.numUpdatedRows ?? 0) > 0;
	}
	/**
	* 内部调度推进票的状态。票进了终态就不能再被后台路径写回非终态：
	* 停止是人的决定，派工、回收、结算都不能把它重新拉起。
	*
	* @returns 是否真的写入了（票已结束时为 false）。
	*/
	async setOpenStatus(id, status, updatedAt, options) {
		const result = await this.db.updateTable("ticket").set(options?.keepPrepareError ? {
			status,
			updatedAt
		} : {
			status,
			updatedAt,
			prepareError: null
		}).where("id", "=", id).where("status", "not in", [...CLOSED_STATUS$2]).executeTakeFirst();
		return Number(result.numUpdatedRows ?? 0) > 0;
	}
	async save(id, patch) {
		await this.db.updateTable("ticket").set(patch).where("id", "=", id).execute();
	}
	async findById(id) {
		return this.db.selectFrom("ticket").selectAll().where("id", "=", id).executeTakeFirst();
	}
	async listRecent(limit = 100) {
		return this.db.selectFrom("ticket").selectAll().orderBy("createdAt", "desc").orderBy("id").limit(Math.max(1, Math.min(1e3, limit))).execute();
	}
	findManyQuery() {
		return this.db.selectFrom("ticket").selectAll().orderBy("createdAt", "desc").orderBy("id");
	}
	async loadFacts(ticketIds) {
		if (!ticketIds.length) return {
			latestWorkers: /* @__PURE__ */ new Map(),
			runningWorkers: /* @__PURE__ */ new Map(),
			pendingAskTicketIds: /* @__PURE__ */ new Set()
		};
		const [workers, asks] = await Promise.all([this.db.selectFrom("worker").selectAll().where("ticketId", "in", ticketIds).orderBy("createdAt").orderBy("id").execute(), this.db.selectFrom("inbox").select("ticketId").where("ticketId", "in", ticketIds).where("kind", "=", "ask").where("status", "=", "pending").where((inner) => inner.or([inner("inbox.deliveryState", "!=", "failed"), inner("inbox.nextRetryAt", "is not", null)])).execute()]);
		const latestWorkers = /* @__PURE__ */ new Map();
		const runningWorkers = /* @__PURE__ */ new Map();
		for (const worker of workers) {
			latestWorkers.set(worker.ticketId, worker);
			if (worker.status === "running") runningWorkers.set(worker.ticketId, worker);
		}
		return {
			latestWorkers,
			runningWorkers,
			pendingAskTicketIds: new Set(asks.map((row) => row.ticketId).filter((id) => Boolean(id)))
		};
	}
	derivedState(row, facts) {
		return deriveTicketState({
			ticket: row,
			latestWorker: facts.latestWorkers.get(row.id) ?? null,
			pendingAsk: facts.pendingAskTicketIds.has(row.id)
		});
	}
	filteredQuery(filters = {}) {
		let query = this.db.selectFrom("ticket");
		if (filters.channel && filters.channel !== "all") query = query.where("ticket.channelId", "=", filters.channel);
		if (filters.projectId && filters.projectId !== "all") query = query.where("ticket.projectId", "=", filters.projectId);
		if (filters.hasPrOnly) query = query.where("ticket.prUrl", "is not", null).where("ticket.prUrl", "!=", "");
		const search = (filters.query ?? "").trim().toLowerCase();
		if (search) {
			const pattern = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
			query = query.where((eb) => eb.or([
				sql`lower("ticket"."id") like ${pattern} escape '\\'`,
				sql`lower("ticket"."title") like ${pattern} escape '\\'`,
				sql`lower(coalesce("ticket"."description", '')) like ${pattern} escape '\\'`,
				sql`lower(coalesce("ticket"."prUrl", '')) like ${pattern} escape '\\'`,
				eb.exists(eb.selectFrom("project").select("project.id").whereRef("project.id", "=", "ticket.projectId").where(sql`lower("project"."name") like ${pattern} escape '\\'`))
			]));
		}
		return query;
	}
	async findManyPage(page = 1, pageSize = 8, filters = {}) {
		const size = Math.max(1, Math.min(100, pageSize));
		const offset = (Math.max(1, page) - 1) * size;
		const candidates = await this.filteredQuery(filters).selectAll("ticket").orderBy("ticket.createdAt", "desc").orderBy("ticket.id").execute();
		const candidateFacts = await this.loadFacts(candidates.map((row) => row.id));
		const matching = candidates.filter((row) => {
			if (!filters.status || filters.status === "all") return true;
			const state = this.derivedState(row, candidateFacts);
			if (filters.status === "in_progress") return !row.paused && [
				"running",
				"queued",
				"review"
			].includes(state.stage);
			if (filters.status === "blocked") return !["ended", "cancelled"].includes(state.stage) && (row.paused !== 0 || state.stage === "needs_human");
			if (filters.status === "completed") return state.stage === "ended";
			if (filters.status === "idle") return row.status === "idle";
			return state.stage === filters.status;
		});
		const total = matching.length;
		const rows = matching.slice(offset, offset + size);
		if (!rows.length) return {
			data: [],
			total
		};
		const ticketIds = rows.map((row) => row.id);
		const projectIds = [...new Set(rows.map((row) => row.projectId))];
		const channelIds = [...new Set(rows.map((row) => row.channelId))];
		const [projects, channels, queuedWorkers, directTriggers, linkedTriggers] = await Promise.all([
			this.db.selectFrom("project").select(["id", "name"]).where("id", "in", projectIds).execute(),
			this.db.selectFrom("channel").select(["id", "name"]).where("id", "in", channelIds).execute(),
			this.db.selectFrom("worker").select([
				"id",
				"ticketId",
				"priority",
				"createdAt"
			]).where("status", "=", "queued").execute(),
			this.db.selectFrom("inbox").innerJoin("trigger", "trigger.id", "inbox.triggerId").innerJoin("trigger_thread", (join) => join.onRef("trigger_thread.triggerId", "=", "trigger.id").on("trigger_thread.relation", "=", "primary")).innerJoin("thread", "thread.id", "trigger_thread.threadId").select([
				"inbox.ticketId",
				"trigger.ref",
				"trigger.kind",
				"trigger.actorName",
				"trigger.url as triggerUrl",
				"trigger.at",
				"trigger.id as triggerId",
				"thread.refId as threadRef",
				"thread.kind as threadKind",
				"thread.url as threadUrl"
			]).where("inbox.ticketId", "in", ticketIds).where("inbox.triggerId", "is not", null).orderBy("trigger.at", "desc").orderBy("trigger.id", "desc").execute(),
			this.db.selectFrom("ticket_thread").innerJoin("trigger_thread", (join) => join.onRef("trigger_thread.threadId", "=", "ticket_thread.threadId").on("trigger_thread.relation", "=", "primary")).innerJoin("trigger", "trigger.id", "trigger_thread.triggerId").innerJoin("thread", "thread.id", "ticket_thread.threadId").select([
				"ticket_thread.ticketId",
				"ticket_thread.createdAt as linkedAt",
				"trigger.ref",
				"trigger.kind",
				"trigger.actorName",
				"trigger.url as triggerUrl",
				"trigger.at",
				"trigger.id as triggerId",
				"thread.refId as threadRef",
				"thread.kind as threadKind",
				"thread.url as threadUrl"
			]).where("ticket_thread.ticketId", "in", ticketIds).orderBy("trigger.at", "desc").orderBy("trigger.id", "desc").execute()
		]);
		const facts = await this.loadFacts(ticketIds);
		const projectById = new Map(projects.map((item) => [item.id, item.name]));
		const channelById = new Map(channels.map((item) => [item.id, item.name]));
		const queueByTicket = queuedPositions(queuedWorkers);
		const publicHttpUrl = (value) => value && /^https?:\/\//i.test(value) ? value : null;
		const triggerByTicket = /* @__PURE__ */ new Map();
		for (const item of directTriggers) {
			if (!item.ticketId || triggerByTicket.has(item.ticketId)) continue;
			triggerByTicket.set(item.ticketId, {
				ref: item.ref,
				kind: item.kind,
				actor: item.actorName ?? null,
				url: publicHttpUrl(item.triggerUrl) ?? publicHttpUrl(item.threadUrl),
				threadRef: item.threadRef ?? null,
				threadKind: item.threadKind ?? null
			});
		}
		const linkedByTicket = /* @__PURE__ */ new Map();
		for (const item of linkedTriggers) {
			if (triggerByTicket.has(item.ticketId)) continue;
			const list = linkedByTicket.get(item.ticketId);
			if (list) list.push(item);
			else linkedByTicket.set(item.ticketId, [item]);
		}
		for (const row of rows) {
			if (triggerByTicket.has(row.id)) continue;
			const candidates = linkedByTicket.get(row.id);
			if (!candidates?.length) continue;
			const picked = candidates.find((item) => item.at <= item.linkedAt) ?? candidates.at(-1);
			triggerByTicket.set(row.id, {
				ref: picked.ref,
				kind: picked.kind,
				actor: picked.actorName ?? null,
				url: publicHttpUrl(picked.triggerUrl) ?? publicHttpUrl(picked.threadUrl),
				threadRef: picked.threadRef ?? null,
				threadKind: picked.threadKind ?? null
			});
		}
		return {
			data: rows.map((row) => {
				const active = facts.runningWorkers.get(row.id);
				const latest = facts.latestWorkers.get(row.id);
				const state = this.derivedState(row, facts);
				const latestTrigger = triggerByTicket.get(row.id);
				const queue = queueByTicket.get(row.id);
				return {
					...row,
					prepareError: state.prepareError,
					stage: state.stage,
					channelName: channelById.get(row.channelId) ?? formatChannelName(row.channelId),
					projectName: projectById.get(row.projectId) ?? null,
					activeSessionId: active?.id ?? null,
					activeSessionStatus: active?.status ?? null,
					latestWorkerId: latest && (latest.status === "running" || latest.startedAt) ? latest.id : null,
					latestWorkerEndedAt: latest?.endedAt ?? null,
					latestTriggerRef: latestTrigger?.ref ?? null,
					latestTriggerKind: latestTrigger?.kind ?? null,
					latestTriggerActor: latestTrigger?.actor ?? null,
					latestTriggerUrl: latestTrigger?.url ?? null,
					latestThreadRef: latestTrigger?.threadRef ?? null,
					latestThreadKind: latestTrigger?.threadKind ?? null,
					queuePosition: queue?.position ?? null,
					queuePriority: queue?.priority ?? null
				};
			}),
			total
		};
	}
	async countFiltered(filters = {}) {
		const since = (/* @__PURE__ */ new Date(Date.now() - 864e5)).toISOString();
		const rows = await this.filteredQuery(filters).selectAll("ticket").execute();
		const facts = await this.loadFacts(rows.map((row) => row.id));
		let added = 0;
		let inProgress = 0;
		let completed = 0;
		let blocked = 0;
		for (const row of rows) {
			const state = this.derivedState(row, facts);
			if (row.createdAt >= since) added++;
			if (!row.paused && [
				"running",
				"queued",
				"review"
			].includes(state.stage)) inProgress++;
			if (state.stage === "ended") completed++;
			if (!["ended", "cancelled"].includes(state.stage) && (row.paused !== 0 || state.stage === "needs_human")) blocked++;
		}
		return {
			all: rows.length,
			added,
			inProgress,
			completed,
			blocked
		};
	}
	/** 全量票，供统计类接口使用；不受分页上限影响。 */
	async listAll() {
		return this.findManyQuery().execute();
	}
	async listFiltered(filters = {}) {
		let query = this.db.selectFrom("ticket").selectAll("ticket").select((eb) => eb.exists(eb.selectFrom("inbox").select("id").whereRef("inbox.ticketId", "=", "ticket.id").where("kind", "=", "ask").where("inbox.status", "=", "pending").where((inner) => inner.or([inner("inbox.deliveryState", "!=", "failed"), inner("inbox.nextRetryAt", "is not", null)]))).as("attention"));
		if (filters.projectId) query = query.where("ticket.projectId", "=", filters.projectId);
		if (filters.status) query = query.where("ticket.status", "=", filters.status);
		else query = query.where("ticket.status", "not in", [...CLOSED_STATUS$2]);
		if (filters.attentionOnly) query = query.where((eb) => eb.exists(eb.selectFrom("inbox").select("id").whereRef("inbox.ticketId", "=", "ticket.id").where("kind", "=", "ask").where("inbox.status", "=", "pending").where((inner) => inner.or([inner("inbox.deliveryState", "!=", "failed"), inner("inbox.nextRetryAt", "is not", null)]))));
		if (filters.supervisorId) query = query.where((eb) => eb.exists(eb.selectFrom("supervisor_ticket").select("ticketId").whereRef("supervisor_ticket.ticketId", "=", "ticket.id").where("supervisorId", "=", filters.supervisorId)));
		const rows = await query.orderBy("ticket.createdAt").orderBy("ticket.id").execute();
		const facts = await this.loadFacts(rows.map((row) => row.id));
		return rows.map((row) => {
			const state = this.derivedState(row, facts);
			return {
				...row,
				attention: state.pendingAsk,
				stage: state.stage,
				prepareError: state.prepareError
			};
		});
	}
	async withThreads(write) {
		const operation = creation$1.then(() => this.db.transaction().execute((trx) => write({
			project: new Project(trx),
			ticket: new Ticket(trx),
			thread: new Thread(trx),
			links: new TicketThread(trx),
			inbox: new Inbox(trx),
			state: new SourceState(trx),
			authorization: new TicketAuthorization(trx)
		})));
		creation$1 = operation.catch(() => void 0);
		return operation;
	}
	async createWithThreads(projectId, title, threadIds, description) {
		if (!threadIds.length) throw new Error("至少需要一条来源话题");
		if (!this.db.isTransaction) return this.withThreads(({ ticket }) => ticket.createWithThreads(projectId, title, threadIds, description));
		const trx = this.db;
		if (!await trx.selectFrom("project").selectAll().where("id", "=", projectId).executeTakeFirst()) throw new Error("项目不存在");
		const ids = [...new Set(threadIds)];
		const threads = await trx.selectFrom("thread").selectAll().where("id", "in", ids).execute();
		if (threads.length !== ids.length) throw new Error("来源话题不存在");
		const now = (/* @__PURE__ */ new Date()).toISOString();
		let sequence = (await trx.selectFrom("ticket").select("id").execute()).reduce((max, row) => {
			const match = /^T-(\d+)$/.exec(row.id);
			return match ? Math.max(max, Number(match[1])) : max;
		}, 0);
		let id = `T-${String(sequence + 1).padStart(3, "0")}`;
		while (await trx.selectFrom("ticket").select("id").where("id", "=", id).executeTakeFirst()) {
			sequence++;
			id = `T-${String(sequence + 1).padStart(3, "0")}`;
		}
		const row = {
			id,
			projectId,
			channelId: threads.find((row) => row.id === ids[0]).channelId,
			title,
			description: description ?? null,
			status: "queued",
			createdAt: now,
			updatedAt: now,
			startedAt: null,
			endedAt: null,
			prUrl: null,
			prState: null,
			ciState: null,
			prepareError: null
		};
		await trx.insertInto("ticket").values(row).execute();
		await trx.updateTable("thread").set({
			projectId,
			triage: "claimed",
			triagedAt: now
		}).where("id", "in", ids).where("triage", "=", "pending").execute();
		for (const [index, threadId] of ids.entries()) await trx.insertInto("ticket_thread").values({
			ticketId: id,
			threadId,
			relation: index === 0 ? "source" : "followed",
			createdAt: new Date(Date.parse(now) + index).toISOString()
		}).execute();
		return await new Ticket(trx).findById(id);
	}
	async requireOpen(id, projectId) {
		const row = await this.findById(id);
		if (!row || projectId !== void 0 && row.projectId !== projectId) throw new Error("工单不存在或不属于当前项目");
		if (CLOSED_STATUS$2.includes(row.status)) throw new Error("工单已结束");
		return row;
	}
	/**
	* 人在这条话题上又说话了，把做完的票唤醒。
	* 人叫停的票不在此列 —— 停止是人的决定，那里的新活要重新分诊，不能被一句 @ 唤醒。
	*
	* @returns 是否真的唤醒（票不是 done / completed 时为 false）。
	*/
	async revive(id, updatedAt) {
		const result = await this.db.updateTable("ticket").set({
			status: "queued",
			endedAt: null,
			updatedAt,
			prepareError: null
		}).where("id", "=", id).where("status", "in", ["done", "completed"]).executeTakeFirst();
		return Number(result.numUpdatedRows ?? 0) > 0;
	}
	async closeThread(threadId, outcome, at) {
		const thread = await this.db.selectFrom("thread").selectAll().where("id", "=", threadId).executeTakeFirst();
		if (!thread?.url || thread.kind !== "pull") return [];
		await this.threadClosed(thread, outcome, at);
		const ended = [];
		for (const { ticketId } of await this.db.selectFrom("ticket_thread").select("ticketId").where("threadId", "=", threadId).orderBy("createdAt").execute()) {
			const row = await this.findById(ticketId);
			if (!row || CLOSED_STATUS$2.includes(row.status)) continue;
			if (!await this.ownsPullRequest(row, thread)) continue;
			if (row.prUrl === thread.url) await this.setPullRequest(ticketId, thread.url, outcome, row.ciState);
			const ticket = await this.findById(ticketId);
			const closed = await this.followsDone(ticket);
			if (!closed || await this.unfinished(ticketId, at)) continue;
			await this.end(ticket, closed.outcome, closed.at);
			ended.push(ticketId);
		}
		return ended;
	}
	async endOnReport(ticketId, at) {
		const ticket = await this.findById(ticketId);
		if (!ticket || CLOSED_STATUS$2.includes(ticket.status)) return false;
		const closed = await this.followsDone(ticket);
		if (!closed) return false;
		await this.end(ticket, closed.outcome, at);
		return true;
	}
	async end(ticket, outcome, at) {
		await this.finish(ticket.id, "done", at, (/* @__PURE__ */ new Date()).toISOString());
		const message = `${ticket.id} 的变更请求已${outcome === "merged" ? "合并" : "关闭"}：${ticket.prUrl ?? ticket.id}`;
		for (const type of ["manager", "orchestrator"]) await new Inbox(this.db).enqueue({
			id: `supermesh:${outcome}:${ticket.id}:${storedRole[type]}`,
			type,
			origin: "system",
			kind: "notice",
			projectId: ticket.projectId,
			ticketId: ticket.id,
			title: outcome === "merged" ? "PR merged" : "PR closed",
			message
		});
	}
	async threadClosed(thread, outcome, at) {
		const updatedAt = (/* @__PURE__ */ new Date()).toISOString();
		const value = JSON.stringify({
			at,
			outcome
		});
		await this.db.insertInto("source_state").values({
			channelId: thread.channelId,
			name: closedName(thread.id),
			value,
			updatedAt
		}).onConflict((oc) => oc.columns(["channelId", "name"]).doUpdateSet({
			value,
			updatedAt
		})).execute();
	}
	/** 这条 PR 是不是这张票自己的：记了 prUrl 只认它，没记时只认建票时的触发来源。 */
	async ownsPullRequest(ticket, thread) {
		if (ticket.prUrl) return ticket.prUrl === thread.url;
		return (await this.sourceThread(ticket.id))?.id === thread.id;
	}
	/** 建票时的触发来源：这条票最早的一条订阅。 */
	async sourceThread(ticketId) {
		return this.db.selectFrom("ticket_thread").innerJoin("thread", "thread.id", "ticket_thread.threadId").selectAll("thread").where("ticket_thread.ticketId", "=", ticketId).orderBy("ticket_thread.createdAt").executeTakeFirst();
	}
	async followsDone(ticket) {
		const counted = await this.ownPullThreads(ticket);
		if (!counted.length) return void 0;
		const closes = [];
		for (const thread of counted) {
			const closed = await this.threadClosedAt(thread);
			if (!closed) return void 0;
			closes.push(closed);
		}
		return closes.sort((left, right) => left.at.localeCompare(right.at)).at(-1);
	}
	/**
	* 算作这张票完成信号的话题：记了 prUrl 就只认它；
	* 没记 prUrl 时只看来源话题里的那条 PR —— 订阅到别的票的 PR 不能让它静默结单。
	*/
	async ownPullThreads(ticket) {
		const threads = await this.pullThreads(ticket.id);
		if (ticket.prUrl) return threads.filter((thread) => thread.url === ticket.prUrl);
		const source = await this.sourceThread(ticket.id);
		return source?.kind === "pull" ? threads.filter((thread) => thread.id === source.id) : [];
	}
	async threadClosedAt(thread) {
		const row = await this.db.selectFrom("source_state").select("value").where("channelId", "=", thread.channelId).where("name", "=", closedName(thread.id)).executeTakeFirst();
		return row ? JSON.parse(row.value) : void 0;
	}
	async pullThreads(ticketId) {
		return this.db.selectFrom("ticket_thread").innerJoin("thread", "thread.id", "ticket_thread.threadId").selectAll("thread").where("ticket_thread.ticketId", "=", ticketId).where("thread.kind", "=", "pull").orderBy("ticket_thread.createdAt").execute();
	}
	async unfinished(ticketId, at) {
		const worker = await this.latestWorker(ticketId);
		if (!worker || !((worker.startedAt ?? worker.createdAt) > at)) return false;
		return !["ready", "dropped"].includes(worker.reportState ?? "");
	}
	async latestWorker(ticketId) {
		return this.db.selectFrom("worker").selectAll().where("ticketId", "=", ticketId).orderBy("createdAt", "desc").orderBy("id", "desc").executeTakeFirst();
	}
	async setPausedIfOpen(id, paused, updatedAt) {
		return this.db.updateTable("ticket").set({
			paused: paused ? 1 : 0,
			updatedAt
		}).where("id", "=", id).where("status", "not in", [...CLOSED_STATUS$2]).returningAll().executeTakeFirst();
	}
};
// src/database/models/ticket-context-thread.ts
var TicketContextThread = class {
	db;
	constructor(db) {
		this.db = db;
	}
	async listByTicket(ticketId) {
		return this.db.selectFrom("ticket_context_thread").selectAll().where("ticketId", "=", ticketId).orderBy("createdAt").orderBy("threadId").execute();
	}
	async listByThread(threadId) {
		return this.db.selectFrom("ticket_context_thread").selectAll().where("threadId", "=", threadId).orderBy("createdAt").orderBy("ticketId").execute();
	}
	async find(ticketId, threadId) {
		return this.db.selectFrom("ticket_context_thread").selectAll().where("ticketId", "=", ticketId).where("threadId", "=", threadId).executeTakeFirst();
	}
	async listEntries(ticketId) {
		return (await this.entryBase().where("ticket_context_thread.ticketId", "=", ticketId).orderBy("ticket_context_thread.createdAt").orderBy("ticket_context_thread.threadId").execute()).map((row) => ({
			ticketId: row.ticketId,
			threadId: row.threadId,
			createdAt: row.linkCreatedAt,
			thread: {
				id: row.threadId,
				channelId: row.channelId,
				projectId: row.projectId,
				refId: row.refId,
				kind: row.kind,
				title: row.title,
				url: row.url,
				createdAt: row.threadCreatedAt,
				updatedAt: row.threadUpdatedAt,
				triage: row.triage,
				triagedAt: row.triagedAt
			}
		}));
	}
	async listEntriesFor(ticketIds) {
		if (!ticketIds.length) return [];
		return (await this.entryBase().where("ticket_context_thread.ticketId", "in", [...ticketIds]).orderBy("ticket_context_thread.createdAt").orderBy("ticket_context_thread.threadId").execute()).map((row) => ({
			ticketId: row.ticketId,
			threadId: row.threadId,
			createdAt: row.linkCreatedAt,
			thread: {
				id: row.threadId,
				channelId: row.channelId,
				projectId: row.projectId,
				refId: row.refId,
				kind: row.kind,
				title: row.title,
				url: row.url,
				createdAt: row.threadCreatedAt,
				updatedAt: row.threadUpdatedAt,
				triage: row.triage,
				triagedAt: row.triagedAt
			}
		}));
	}
	entryBase() {
		return this.db.selectFrom("ticket_context_thread").innerJoin("thread", "thread.id", "ticket_context_thread.threadId").select([
			"ticket_context_thread.ticketId as ticketId",
			"ticket_context_thread.threadId as threadId",
			"ticket_context_thread.createdAt as linkCreatedAt",
			"thread.channelId as channelId",
			"thread.projectId as projectId",
			"thread.refId as refId",
			"thread.kind as kind",
			"thread.title as title",
			"thread.url as url",
			"thread.createdAt as threadCreatedAt",
			"thread.updatedAt as threadUpdatedAt",
			"thread.triage as triage",
			"thread.triagedAt as triagedAt"
		]);
	}
	async link(ticketId, threadId, createdAt) {
		const result = await this.db.insertInto("ticket_context_thread").values({
			ticketId,
			threadId,
			createdAt
		}).onConflict((oc) => oc.columns(["ticketId", "threadId"]).doNothing()).executeTakeFirst();
		return Number(result.numInsertedOrUpdatedRows) > 0;
	}
	async unlink(ticketId, threadId) {
		const result = await this.db.deleteFrom("ticket_context_thread").where("ticketId", "=", ticketId).where("threadId", "=", threadId).executeTakeFirst();
		return Number(result.numDeletedRows) > 0;
	}
};
// src/database/models/ticket-link.ts
var TicketLink = class {
	db;
	constructor(db) {
		this.db = db;
	}
	async listByTicket(ticketId) {
		return this.db.selectFrom("ticket_link").selectAll().where("ticketId", "=", ticketId).orderBy("kind").orderBy("relatedId").execute();
	}
	async listByRelated(relatedId) {
		return this.db.selectFrom("ticket_link").selectAll().where("relatedId", "=", relatedId).orderBy("kind").orderBy("ticketId").execute();
	}
	async listDependsOn(ticketId) {
		return this.db.selectFrom("ticket_link").selectAll().where("ticketId", "=", ticketId).where("kind", "=", "depends").execute();
	}
	async link(ticketId, relatedId, kind, createdAt) {
		await this.db.insertInto("ticket_link").values({
			ticketId,
			relatedId,
			kind,
			createdAt
		}).onConflict((oc) => oc.columns([
			"ticketId",
			"relatedId",
			"kind"
		]).doNothing()).execute();
	}
	async unlink(ticketId, relatedId, kind) {
		await this.db.deleteFrom("ticket_link").where("ticketId", "=", ticketId).where("relatedId", "=", relatedId).where("kind", "=", kind).execute();
	}
	async listAll() {
		return this.db.selectFrom("ticket_link").selectAll().orderBy("createdAt").execute();
	}
};
// src/database/models/trigger.ts
var Trigger = class Trigger extends Model {
	constructor(db) {
		super(db, "trigger", "id");
	}
	withPrimary(db = this.db) {
		return db.selectFrom("trigger").innerJoin("trigger_thread", (join) => join.onRef("trigger_thread.triggerId", "=", "trigger.id").on("trigger_thread.relation", "=", "primary")).selectAll("trigger").select("trigger_thread.threadId as threadId");
	}
	async listByThread(threadId, limit = 50) {
		return this.withPrimary().where("trigger_thread.threadId", "=", threadId).orderBy("trigger.at", "desc").orderBy("trigger.id", "desc").limit(limit).execute();
	}
	async lastByThread(threadId) {
		return this.withPrimary().where("trigger_thread.threadId", "=", threadId).orderBy("trigger.at", "desc").orderBy("trigger.id", "desc").executeTakeFirst();
	}
	async listByChannelSince(channelId, since) {
		return this.withPrimary().where("trigger.channelId", "=", channelId).where("trigger.at", ">", since).orderBy("trigger.at").execute();
	}
	async listByRef(channelId, ref) {
		return this.withPrimary().where("trigger.channelId", "=", channelId).where("trigger.ref", "=", ref).orderBy("trigger.at", "desc").execute();
	}
	async exists(id) {
		return await this.db.selectFrom("trigger").select("id").where("id", "=", id).executeTakeFirst() !== void 0;
	}
	async findById(id) {
		return this.withPrimary().where("trigger.id", "=", id).executeTakeFirst();
	}
	async findLatestByThread(threadId) {
		return this.withPrimary().where("trigger_thread.threadId", "=", threadId).orderBy("trigger.at", "desc").orderBy("trigger.id", "desc").executeTakeFirst();
	}
	async findLatestByTicket(ticketId) {
		return this.withPrimary().innerJoin("ticket_thread", "ticket_thread.threadId", "trigger_thread.threadId").where("ticket_thread.ticketId", "=", ticketId).where("ticket_thread.relation", "!=", "context").orderBy("trigger.at", "desc").orderBy("trigger.id", "desc").executeTakeFirst();
	}
	async listRecent(limit = 100) {
		return this.withPrimary().orderBy("trigger.at", "desc").orderBy("trigger.id").limit(Math.max(1, Math.min(1e3, limit))).execute();
	}
	/**
	* 同一条消息会被编辑：id 不变，正文、点名和时间都会变。
	* 重读时按最新事实覆盖，否则「先发评论、再补一句 @bot」会永久停在没点名的旧判定上，
	* 建票和回复两道闸都读这一行，会一起把人挡在外面。
	*/
	async ingest(value) {
		const { threadId, ...trigger } = value;
		return this.db.transaction().execute(async (trx) => {
			await trx.insertInto("trigger").values(trigger).onConflict((oc) => oc.column("id").doUpdateSet({
				actorName: trigger.actorName ?? null,
				human: trigger.human ?? 1,
				mentioned: trigger.mentioned ?? 0,
				text: trigger.text,
				url: trigger.url ?? null,
				at: trigger.at,
				ref: trigger.ref ?? null
			})).execute();
			if (!await trx.selectFrom("trigger_thread").select("threadId").where("triggerId", "=", value.id).where("relation", "=", "primary").executeTakeFirst()) await trx.insertInto("trigger_thread").values({
				triggerId: value.id,
				threadId,
				relation: "primary",
				createdAt: value.at
			}).execute();
			return await new Trigger(trx).findById(value.id);
		});
	}
};
// src/database/models/trigger-disposition.ts
let sequence = 0;
function nextId() {
	sequence = (sequence + 1) % 1e6;
	return `${Date.now().toString(36).padStart(10, "0")}-${String(sequence).padStart(6, "0")}-${randomUUID().slice(0, 8)}`;
}
var TriggerDisposition = class {
	db;
	constructor(db) {
		this.db = db;
	}
	async append(input) {
		const row = {
			id: nextId(),
			triggerId: input.triggerId,
			stage: input.stage,
			outcome: input.outcome,
			reason: input.reason,
			at: input.at,
			ticketId: input.ticketId ?? null
		};
		await this.db.insertInto("trigger_disposition").values(row).execute();
		return row;
	}
	async appendIfLatestDiffers(input) {
		const prior = await this.latest(input.triggerId, input.stage);
		if (prior && prior.outcome === input.outcome && prior.reason === input.reason && (prior.ticketId ?? null) === (input.ticketId ?? null)) return false;
		await this.append(input);
		return true;
	}
	async latest(triggerId, stage) {
		return this.db.selectFrom("trigger_disposition").selectAll().where("triggerId", "=", triggerId).where("stage", "=", stage).orderBy("at", "desc").orderBy(sql`rowid`, "desc").executeTakeFirst();
	}
	async listByTrigger(triggerId) {
		return this.db.selectFrom("trigger_disposition").selectAll().where("triggerId", "=", triggerId).orderBy("at", "asc").orderBy(sql`rowid`, "asc").execute();
	}
	async listByTriggers(triggerIds) {
		const rows = [];
		for (const chunk of chunks(triggerIds)) rows.push(...await this.db.selectFrom("trigger_disposition").selectAll().where("triggerId", "in", chunk).orderBy("at", "asc").orderBy(sql`rowid`, "asc").execute());
		return rows;
	}
	async latestRejected(channelId) {
		return await this.db.selectFrom("trigger_disposition").innerJoin("trigger", "trigger.id", "trigger_disposition.triggerId").innerJoin("trigger_thread", (join) => join.onRef("trigger_thread.triggerId", "=", "trigger.id").on("trigger_thread.relation", "=", "primary")).select([
			"trigger_disposition.triggerId",
			"trigger.channelId",
			"trigger_thread.threadId as threadId",
			"trigger.actorName",
			"trigger_disposition.stage",
			"trigger_disposition.outcome",
			"trigger_disposition.reason",
			"trigger_disposition.at"
		]).where("trigger.channelId", "=", channelId).where("trigger_disposition.stage", "=", "admission").where("trigger_disposition.outcome", "!=", "admitted").orderBy("trigger_disposition.at", "desc").orderBy(sql`"trigger_disposition"."rowid"`, "desc").executeTakeFirst();
	}
};
function chunks(ids) {
	const unique = [...new Set(ids)];
	const result = [];
	for (let index = 0; index < unique.length; index += 400) result.push(unique.slice(index, index + 400));
	return result;
}
// src/database/models/trigger-thread.ts
var TriggerThread = class {
	db;
	constructor(db) {
		this.db = db;
	}
	async primaryThreadId(triggerId) {
		return (await this.db.selectFrom("trigger_thread").select("threadId").where("triggerId", "=", triggerId).where("relation", "=", "primary").executeTakeFirst())?.threadId;
	}
	async find(triggerId, threadId) {
		return this.db.selectFrom("trigger_thread").selectAll().where("triggerId", "=", triggerId).where("threadId", "=", threadId).executeTakeFirst();
	}
	async listByTrigger(triggerId) {
		return this.db.selectFrom("trigger_thread").selectAll().where("triggerId", "=", triggerId).orderBy("relation", "desc").orderBy("createdAt").orderBy("threadId").execute();
	}
	async listContextThreads(triggerId) {
		return (await this.contextBase().where("trigger_thread.triggerId", "=", triggerId).orderBy("trigger_thread.createdAt").orderBy("trigger_thread.threadId").execute()).map(toContextThread);
	}
	async listContextThreadsFor(triggerIds) {
		if (!triggerIds.length) return [];
		return (await this.contextBase().where("trigger_thread.triggerId", "in", [...triggerIds]).orderBy("trigger_thread.createdAt").orderBy("trigger_thread.threadId").execute()).map(toContextThread);
	}
	contextBase() {
		return this.db.selectFrom("trigger_thread").innerJoin("thread", "thread.id", "trigger_thread.threadId").select([
			"trigger_thread.triggerId as triggerId",
			"trigger_thread.relation as relation",
			"trigger_thread.createdAt as linkCreatedAt",
			"thread.id as id",
			"thread.channelId as channelId",
			"thread.projectId as projectId",
			"thread.refId as refId",
			"thread.kind as kind",
			"thread.title as title",
			"thread.url as url",
			"thread.createdAt as threadCreatedAt",
			"thread.updatedAt as threadUpdatedAt",
			"thread.triage as triage",
			"thread.triagedAt as triagedAt"
		]).where("trigger_thread.relation", "!=", "primary");
	}
	async addContext(triggerId, threadId, relation, createdAt) {
		const result = await this.db.insertInto("trigger_thread").values({
			triggerId,
			threadId,
			relation,
			createdAt
		}).onConflict((oc) => oc.columns(["triggerId", "threadId"]).doNothing()).executeTakeFirst();
		return Number(result.numInsertedOrUpdatedRows) > 0;
	}
	async removeContext(triggerId, threadId) {
		const result = await this.db.deleteFrom("trigger_thread").where("triggerId", "=", triggerId).where("threadId", "=", threadId).where("relation", "!=", "primary").executeTakeFirst();
		return Number(result.numDeletedRows) > 0;
	}
	async relationsOf(triggerId) {
		return (await this.db.selectFrom("trigger_thread").select("relation").where("triggerId", "=", triggerId).orderBy("relation").execute()).map((row) => row.relation);
	}
};
function toContextThread(row) {
	return {
		triggerId: row.triggerId,
		threadId: row.id,
		relation: row.relation,
		createdAt: row.linkCreatedAt,
		thread: {
			id: row.id,
			channelId: row.channelId,
			projectId: row.projectId,
			refId: row.refId,
			kind: row.kind,
			title: row.title,
			url: row.url,
			createdAt: row.threadCreatedAt,
			updatedAt: row.threadUpdatedAt,
			triage: row.triage,
			triagedAt: row.triagedAt
		}
	};
}
// src/utils/branch.ts
/**
* 分支名固定为 `dsh/<任务名称>`，只用 ASCII 字母数字：标题里的字母数字压成一段，
* 标题本身没有可用的 ASCII 时用任务号的短摘要兜底。
* PR 归哪张票只看会话证据，分支名不参与匹配。
*/
function worktreeBranch(title, ticketId) {
	const slug = title.normalize("NFKD").replace(/[\u0300-\u036F]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/g, "");
	if (slug.length >= 3) return `dsh/${slug}`;
	const digest = createHash("sha256").update(ticketId).digest("hex").slice(0, 6);
	return `dsh/${slug ? `${slug}-${digest}` : `task-${digest}`}`;
}
// src/database/models/worker.ts
const missingWorkingDirectory = "cannot get property \"workingDirectory\" without inject";
function endedExecutions(db) {
	return db.selectFrom("worker").innerJoin("ticket", "ticket.id", "worker.ticketId").innerJoin("project", "project.id", "ticket.projectId").selectAll("worker").where("ticket.endedAt", "is", null).where("ticket.paused", "=", 0).where((eb) => eb.or([eb("ticket.prState", "is", null), eb("ticket.prState", "not in", ["merged", "closed"])])).where("project.enabled", "=", 1).where("worker.status", "=", "ended").whereRef("worker.startedAt", "<=", "worker.endedAt").where("worker.id", "=", (eb) => eb.selectFrom("worker as latest").select("latest.id").whereRef("latest.ticketId", "=", "ticket.id").orderBy("latest.createdAt", "desc").orderBy("latest.id", "desc").limit(1)).where((eb) => eb.not(eb.exists(eb.selectFrom("worker as active").select("active.id").where("active.status", "!=", "ended").where((inner) => inner.or([inner("active.ticketId", "=", inner.ref("ticket.id")), inner("active.worktree", "=", inner.ref("worker.worktree"))])))));
}
function idleExecutions(db) {
	return endedExecutions(db).where("ticket.status", "=", "idle").where((eb) => eb.or([eb("worker.reportState", "is", null), eb("worker.reportState", "=", "progress")]));
}
function failedRestores(db) {
	return idleExecutions(db).where("ticket.prepareError", "=", missingWorkingDirectory).where("worker.endedReason", "=", "failed").whereRef("worker.endedAt", "=", "ticket.updatedAt").where("worker.worktree", "is not", null).where("worker.branch", "!=", "").where((eb) => eb.not(eb.exists(eb.selectFrom("inbox").select("inbox.id").whereRef("inbox.workerId", "=", "worker.id").where("inbox.kind", "=", "ask").where("inbox.status", "=", "pending"))));
}
function directExecution(db, id) {
	return endedExecutions(db).where("worker.id", "=", id).where("ticket.status", "in", ["idle", "review"]).where("ticket.prepareError", "is", null).where((eb) => eb.not(eb.exists(eb.selectFrom("ticket_link").innerJoin("ticket as upstream", "upstream.id", "ticket_link.relatedId").select("upstream.id").whereRef("ticket_link.ticketId", "=", "ticket.id").where("ticket_link.kind", "=", "depends").where("upstream.status", "not in", [
		"done",
		"completed",
		"cancelled"
	]))));
}
var Worker = class Worker extends Model {
	constructor(db) {
		super(db, "worker", "id");
	}
	async listByTicket(ticketId) {
		return this.db.selectFrom("worker").selectAll().where("ticketId", "=", ticketId).orderBy("createdAt").execute();
	}
	async listRunning() {
		return this.db.selectFrom("worker").selectAll().where("status", "=", "running").orderBy("startedAt").execute();
	}
	async listFailedRestores() {
		return failedRestores(this.db).execute();
	}
	async findDirectExecution(id) {
		return directExecution(this.db, id).executeTakeFirst();
	}
	async claimFailedRestore(previous, projectId) {
		return this.db.transaction().execute(async (trx) => {
			const row = await failedRestores(trx).where("worker.id", "=", previous.id).where("ticket.projectId", "=", projectId).executeTakeFirst();
			if (!row || row.ticketId !== previous.ticketId || row.endedAt !== previous.endedAt || row.worktree !== previous.worktree || row.branch !== previous.branch) return false;
			await trx.updateTable("worker").set({
				status: "running",
				endedAt: null,
				endedReason: null,
				backgroundUntil: null
			}).where("id", "=", row.id).execute();
			await trx.updateTable("ticket").set({
				status: "running",
				prepareError: null,
				updatedAt: (/* @__PURE__ */ new Date()).toISOString()
			}).where("id", "=", row.ticketId).execute();
			return true;
		});
	}
	async findRunningByBranch(branch) {
		return this.db.selectFrom("worker").selectAll().where("branch", "=", branch).where("status", "=", "running").executeTakeFirst();
	}
	async start(id, startedAt) {
		return this.db.transaction().execute(async (trx) => {
			const worker = await trx.selectFrom("worker").innerJoin("ticket", "ticket.id", "worker.ticketId").select(["worker.branch", "ticket.projectId"]).where("worker.id", "=", id).executeTakeFirstOrThrow();
			if (worker.branch === "" && await new Worker(trx).projectCheckoutBusy(worker.projectId, id)) return false;
			await trx.updateTable("worker").set((eb) => ({
				status: "running",
				startedAt: eb.fn.coalesce("startedAt", eb.val(startedAt))
			})).where("id", "=", id).execute();
			return true;
		});
	}
	async projectCheckoutBusy(projectId, exceptId) {
		const running = await this.db.selectFrom("worker").innerJoin("ticket", "ticket.id", "worker.ticketId").select("worker.id").where("ticket.projectId", "=", projectId).where("worker.id", "!=", exceptId).where("worker.branch", "=", "").where("worker.status", "=", "running").executeTakeFirst();
		return Boolean(running);
	}
	/**
	* 已结束但会话还在：把记录拉回 running，让续发的一轮有人收尾。
	* 票还在等答案或 review 意见时同样回到 running；票已终态就不再拉起。
	*/
	async resume(id, at, direct) {
		return this.db.transaction().execute(async (trx) => {
			const worker = direct ? await directExecution(trx, id).where("project.id", "=", direct.project.id).where("project.workspaceId", "=", direct.project.workspaceId).where("project.directory", "=", direct.project.directory).executeTakeFirst() : await new Worker(trx).findById(id);
			if (!worker || worker.status !== "ended") return false;
			if (direct) {
				const { current } = direct;
				if (worker.ticketId !== current.ticketId || worker.endedAt !== current.endedAt || worker.branch !== current.branch || worker.worktree !== current.worktree) return false;
			}
			const ticket = await trx.selectFrom("ticket").selectAll().where("id", "=", worker.ticketId).executeTakeFirst();
			if (worker.branch === "" && ticket && await new Worker(trx).projectCheckoutBusy(ticket.projectId, id)) throw new Error("项目目录已有 Worker 在执行，请稍后再试");
			await trx.updateTable("worker").set({
				status: "running",
				endedAt: null,
				endedReason: null,
				backgroundUntil: null
			}).where("id", "=", id).where("status", "=", "ended").execute();
			if (ticket && ![
				"done",
				"completed",
				"cancelled"
			].includes(ticket.status)) await new Ticket(trx).start(ticket.id, at, at);
			return true;
		});
	}
	async end(id, endedReason, endedAt) {
		await this.db.updateTable("worker").set({
			status: "ended",
			endedReason,
			endedAt
		}).where("id", "=", id).execute();
	}
	async setReport(id, reportState, report, reportAt) {
		await this.db.updateTable("worker").set({
			reportState,
			report,
			reportAt
		}).where("id", "=", id).execute();
	}
	async setBackgroundUntil(id, backgroundUntil) {
		await this.db.updateTable("worker").set({ backgroundUntil }).where("id", "=", id).execute();
	}
	async setRecoveryNote(id, recoveryNote) {
		await this.db.updateTable("worker").set({ recoveryNote }).where("id", "=", id).execute();
	}
	async findById(id) {
		return this.db.selectFrom("worker").selectAll().where("id", "=", id).executeTakeFirst();
	}
	async listSessionIds() {
		return (await this.db.selectFrom("worker").select("id").execute()).map((row) => row.id);
	}
	/** 每张票只有最新一条 worker 记录是当前执行会话；更早的轮次折叠，不再作为 Worker 展示。 */
	async listCurrentSessionIds() {
		const rows = await this.db.selectFrom("worker").select(["id", "ticketId"]).orderBy("createdAt").orderBy("id").execute();
		const current = /* @__PURE__ */ new Map();
		for (const row of rows) current.set(row.ticketId, row.id);
		return [...current.values()];
	}
	/** 已结束但还记着工作树路径的记录：启动回收只扫这些票，避免每次启动遍历全部历史票。 */
	async listEndedWorktrees() {
		return this.db.selectFrom("worker").selectAll().where("status", "=", "ended").where("worktree", "is not", null).execute();
	}
	/** 同一工作树可能被后来的轮次复用：回收前确认没有仍在跑的记录指着它。 */
	async hasActiveWorktree(path, exceptId) {
		const row = await this.db.selectFrom("worker").select("id").where("worktree", "=", path).where("id", "!=", exceptId).where("status", "!=", "ended").executeTakeFirst();
		return Boolean(row);
	}
	async listQueued() {
		return this.db.selectFrom("worker").selectAll().where("status", "=", "queued").orderBy("priority", "desc").orderBy("createdAt").orderBy("id").execute();
	}
	/**
	* 把票放进派工队列。`fresh` 为真时新建一个 worker 记录（沿用原分支与 worktree），
	* 用于旧会话已被归档、无法再激活的情形 —— 那时复用同一个 id 只会一直失败。
	*/
	async queue(ticketId, projectId, branch, fresh = false, priority = "background") {
		if (branch && !/^[\w./-]+$/.test(branch)) throw new Error("分支名只能是 ASCII");
		return this.db.transaction().execute(async (trx) => {
			const ticket = await trx.selectFrom("ticket").selectAll().where("id", "=", ticketId).where("projectId", "=", projectId).executeTakeFirst();
			if (!ticket || [
				"done",
				"completed",
				"cancelled"
			].includes(ticket.status)) throw new Error("工单不存在、已结束或不属于当前项目");
			if (ticket.paused) throw new Error("工单已暂停");
			if (!(await trx.selectFrom("project").selectAll().where("id", "=", projectId).executeTakeFirst())?.enabled) throw new Error("项目未启用");
			const depends = await trx.selectFrom("ticket_link").select("relatedId").where("ticketId", "=", ticketId).where("kind", "=", "depends").execute();
			for (const link of depends) {
				const related = await trx.selectFrom("ticket").select(["id", "status"]).where("id", "=", link.relatedId).executeTakeFirst();
				if (related && ![
					"done",
					"completed",
					"cancelled"
				].includes(related.status)) throw new Error(`依赖的 ${related.id} 还没完成`);
			}
			const existing = await trx.selectFrom("worker").selectAll().where("ticketId", "=", ticketId).where("status", "!=", "ended").executeTakeFirst();
			if (existing && branch !== void 0 && existing.branch === "" !== (branch === "")) throw new Error("Worker 已排队或运行，不能切换工作目录模式");
			if (existing) {
				if (priority === "human" && existing.priority !== "human") {
					await trx.updateTable("worker").set({ priority: "human" }).where("id", "=", existing.id).execute();
					return await new Worker(trx).findById(existing.id);
				}
				return existing;
			}
			const previous = await trx.selectFrom("worker").selectAll().where("ticketId", "=", ticketId).orderBy("createdAt", "desc").orderBy("id", "desc").executeTakeFirst();
			const now = new Date(Math.max(Date.now(), previous ? Date.parse(previous.createdAt) + 1 : 0)).toISOString();
			const nextBranch = branch ?? (previous?.branch || null);
			const nextWorktree = nextBranch !== "" && previous?.branch === nextBranch ? previous?.worktree ?? null : null;
			const changedMode = previous?.branch === "" !== (nextBranch === "");
			const queued = await trx.updateTable("ticket").set({
				status: "queued",
				prepareError: null,
				updatedAt: now
			}).where("id", "=", ticketId).where("status", "not in", [
				"done",
				"completed",
				"cancelled"
			]).executeTakeFirst();
			if (!Number(queued.numUpdatedRows ?? 0)) throw new Error("工单已结束");
			if (previous && !fresh && !changedMode && !(previous.endedReason === "failed" && !previous.startedAt)) {
				await trx.updateTable("worker").set({
					status: "queued",
					priority,
					startedAt: null,
					endedAt: null,
					endedReason: null,
					reportState: null,
					report: null,
					reportAt: null,
					backgroundUntil: null,
					recoveryNote: null,
					branch: nextBranch
				}).where("id", "=", previous.id).execute();
				return await new Worker(trx).findById(previous.id);
			}
			const id = randomUUID();
			await trx.insertInto("worker").values({
				id,
				ticketId,
				status: "queued",
				priority,
				createdAt: now,
				startedAt: null,
				endedAt: null,
				title: ticket.title,
				endedReason: null,
				branch: nextBranch,
				worktree: nextWorktree,
				reportState: null,
				report: null,
				reportAt: null,
				backgroundUntil: null,
				recoveryNote: null
			}).execute();
			return await new Worker(trx).findById(id);
		});
	}
	async setPriority(id, priority) {
		await this.db.updateTable("worker").set({ priority }).where("id", "=", id).execute();
	}
	async requeue(id) {
		await this.db.updateTable("worker").set({
			status: "queued",
			startedAt: null,
			endedAt: null,
			endedReason: null,
			reportState: null,
			report: null,
			reportAt: null,
			backgroundUntil: null
		}).where("id", "=", id).execute();
	}
	async reportProgress(id, reportState, report) {
		await this.db.transaction().execute(async (trx) => {
			const worker = await new Worker(trx).findById(id);
			if (!worker || worker.status === "ended") throw new Error("Worker 已结束或不存在");
			const ticket = await trx.selectFrom("ticket").selectAll().where("id", "=", worker.ticketId).executeTakeFirst();
			if (!ticket || [
				"done",
				"completed",
				"cancelled"
			].includes(ticket.status)) throw new Error("工单已结束或不存在");
			const now = (/* @__PURE__ */ new Date()).toISOString();
			await new Worker(trx).setReport(id, reportState, report, now);
			if (reportState === "progress" && worker.status === "running") await new Inbox(trx).enqueue({
				type: "manager",
				projectId: ticket.projectId,
				origin: "worker",
				kind: "notice",
				ticketId: ticket.id,
				workerId: id,
				title: `${ticket.id} 执行中：${report.split("\n", 1)[0]}`,
				message: ticket.prUrl && !report.includes(ticket.prUrl) ? `${report}\n${ticket.prUrl}` : report
			});
			if (reportState === "ready") await new Ticket(trx).endOnReport(ticket.id, now);
		});
	}
};
// src/database/utils/migration.ts
/**
* 把 SQL 文本包成 Kysely 迁移。
*
* 两个坑都在这里绕开：
* 1. Kysely 的 SQLite 适配器用 `prepare()` 执行，多语句**不报错、只跑第一条**，
*    所以改用 `DatabaseSync.exec()`，让 SQLite 自己解析整段脚本。
* 2. 适配器的 `supportsTransactionalDdl` 为 false，迁移不会被自动包进事务，
*    所以这里手动 BEGIN/COMMIT，一个迁移文件要么整篇生效、要么整篇回滚。
*
* 没有用 `kysely-migrate-sql`：它 0.2.0 从 `kysely` 根导入 `Migrator`，
* 而 Kysely 0.29 起该导出只在 `kysely/migration`，模块加载即抛
* `SyntaxError: does not provide an export named 'Migrator'`。
*/
var MigrationProvider = class {
	database;
	migrations;
	/**
	* @param database - 执行迁移的连接；必须与实际使用的同一个实例。
	* @param migrations - 迁移名到 SQL 全文的映射，按名字排序执行。
	*/
	constructor(database, migrations) {
		this.database = database;
		this.migrations = migrations;
	}
	async getMigrations() {
		return Object.fromEntries(Object.entries(this.migrations).map(([name, sql]) => [name, { up: async () => {
			const foreignKeys = this.database.prepare("PRAGMA foreign_keys").get()?.foreign_keys;
			this.database.exec("PRAGMA foreign_keys=OFF");
			this.database.exec("BEGIN");
			try {
				this.database.exec(sql);
				if (this.database.prepare("PRAGMA foreign_key_check").all().length) throw new Error(`Migration violates foreign key constraints: ${name}`);
				this.database.exec("COMMIT");
			} catch (error) {
				this.database.exec("ROLLBACK");
				throw error;
			} finally {
				this.database.exec(foreignKeys ? "PRAGMA foreign_keys=ON" : "PRAGMA foreign_keys=OFF");
			}
		} }]));
	}
};
// src/database/index.ts
const worker$1 = process.env.VITEST_POOL_ID ?? process.env.VITEST_WORKER_ID;
const name = worker$1 ? `data.worker-${worker$1}.db` : "data.db";
const file = worker$1 ? name : join(DSH_PLUGIN_HOME, name);
if (!worker$1) {
	mkdirSync(DSH_PLUGIN_HOME, { recursive: true });
	const legacy = join(process.cwd(), name);
	if (!existsSync(file) && existsSync(legacy)) copyFileSync(legacy, file);
}
const database = new DatabaseSync(file);
database.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 5000;");
const connection = new Kysely({ dialect: new NodeSqliteDialect({ database }) });
const db = Object.assign(connection, {
	channel: new Channel(connection),
	channelAccount: new ChannelAccount(connection),
	ciWatch: new CiWatch(connection),
	deliveryAck: new DeliveryAck(connection),
	inbox: new Inbox(connection),
	project: new Project(connection),
	reference: new Reference(connection),
	sourceState: new SourceState(connection),
	sourceAdmin: new SourceAdmin(connection),
	supervisor: new Supervisor(connection),
	supervisorTicket: new SupervisorTicket(connection),
	thread: new Thread(connection),
	ticket: new Ticket(connection),
	ticketContextThread: new TicketContextThread(connection),
	ticketAuthorization: new TicketAuthorization(connection),
	ticketLink: new TicketLink(connection),
	ticketThread: new TicketThread(connection),
	trigger: new Trigger(connection),
	triggerDisposition: new TriggerDisposition(connection),
	triggerRoute: new TriggerRoute(connection),
	triggerThread: new TriggerThread(connection),
	worker: new Worker(connection)
});
const { error } = await new Migrator({
	db,
	provider: new MigrationProvider(database, migrations)
}).migrateToLatest();
if (error) throw error;
// src/runtime/singlet.ts
const pending = /* @__PURE__ */ new Map();
/** 超过这个时长还占着 key 的，视为卡死：不再复用它的 Promise，改为重新执行。 */
const STALE_MS = 12e4;
function resolveKey(keyOrGen, args) {
	return typeof keyOrGen === "function" ? keyOrGen(...args) : keyOrGen;
}
/**
* 【单飞原语】同一 key 正在执行时复用同一个 Promise，不排队、不阻塞调用方。
*
* 超过 `STALE_MS` 仍未结束的记录判定为卡死并让位：新调用重新执行，
* 而不是继续等一个可能永不 settle 的 Promise。原任务之后才结束时，
* 它的 settle 不会误删新记录（按记录身份比对）。
*
* @param keyOrGen 静态 key 或按入参生成 key 的函数
* @param fn 需要单飞保护的异步函数
*
* @example
* export const worker = defineService({
*   reconcile: singlet('worker:slots', async () => {
*     await db.worker.listRunning()
*   }),
*   process: singlet(id => `worker:process:${id}`, async (id: string) => {
*     await runFor(id)
*   }),
* })
*/
function singlet(keyOrGen, fn) {
	return ((...args) => {
		const key = resolveKey(keyOrGen, args);
		const current = pending.get(key);
		if (current && Date.now() - current.startedAt < 12e4) return current.promise;
		const task = Promise.resolve().then(() => fn(...args));
		const record = {
			promise: task,
			startedAt: Date.now(),
			key
		};
		pending.set(key, record);
		const settle = () => {
			if (pending.get(key) === record) pending.delete(key);
		};
		task.then(settle, settle);
		return task;
	});
}
/** 立即执行一次，等价于 `singlet(key, fn)(...args)`，省掉尾随的调用括号。 */
singlet.immediate = function immediate(keyOrGen, fn, ...args) {
	return singlet(keyOrGen, fn)(...args);
};
singlet.busy = function busy(key) {
	return key === void 0 ? pending.size > 0 : pending.has(key);
};
singlet.keys = function keys() {
	return [...pending.keys()];
};
/** 卡住超过 `STALE_MS` 的 key 与已运行时长，用于排查采集或投递停摆。 */
singlet.stale = function stale() {
	const now = Date.now();
	return [...pending.values()].map((record) => ({
		key: record.key,
		runningMs: now - record.startedAt
	})).filter((record) => record.runningMs >= STALE_MS);
};
singlet.drain = async function drain() {
	while (pending.size) await Promise.allSettled([...pending.values()].map((record) => record.promise));
};
// src/storage/index.ts
const storage = createStorage({ driver: fs({
	atomic: true,
	base: DSH_PLUGIN_HOME
}) });
// src/utils/service.ts
function defineService(service) {
	return service;
}
// src/service/setting.ts
const defaults = {
	models: {
		orchestrator: null,
		manager: null,
		supervisor: null,
		worker: null,
		observer: null
	},
	workerPreset: null,
	administrators: [],
	inferred: "observe",
	maxWorkers: 10,
	humanReservedSlots: 1,
	backgroundLimitMinutes: 30,
	autoMerge: false,
	autoMergeMaxLines: 200,
	autoArchiveWorkers: false,
	inboxPush: true,
	deliveryMaxAttempts: 3,
	deliveryRetryCeilingSeconds: 60,
	collectIntervalSeconds: 60,
	updatedAt: ""
};
const limits = {
	maxWorkers: [1, 16],
	humanReservedSlots: [0, 16],
	backgroundLimitMinutes: [1, 1440],
	autoMergeMaxLines: [1, 1e4],
	deliveryMaxAttempts: [1, 20],
	deliveryRetryCeilingSeconds: [2, 3600],
	collectIntervalSeconds: [60, 3600]
};
const roles$1 = Object.keys(defaults.models);
const storedRoles = [
	...roles$1,
	"main",
	"project"
];
let writing$2 = Promise.resolve();
const setting = defineService({
	async load() {
		const value = await storage.getItem("setting.json");
		if (value === null) return {
			...defaults,
			administrators: [],
			models: { ...defaults.models }
		};
		if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid_stored_settings");
		const { updatedAt, ...patch } = value;
		if (updatedAt !== void 0 && typeof updatedAt !== "string" || !valid(patch, true)) throw new Error("invalid_stored_settings");
		return {
			...defaults,
			...patch,
			workerPreset: normalizeWorkerPreset(patch.workerPreset),
			administrators: normalizeAdministrators(patch.administrators ?? []),
			models: normalizeModels(patch.models),
			...updatedAt === void 0 ? {} : { updatedAt }
		};
	},
	save(patch) {
		if (!valid(patch)) return Promise.reject(/* @__PURE__ */ new TypeError("invalid_config"));
		const updates = {
			...patch,
			...patch.workerPreset === void 0 ? {} : { workerPreset: normalizeWorkerPreset(patch.workerPreset) },
			...patch.administrators === void 0 ? {} : { administrators: normalizeAdministrators(patch.administrators) },
			...patch.models === void 0 ? {} : { models: normalizeModels(patch.models) }
		};
		const operation = writing$2.then(async () => {
			const next = {
				...await setting.load(),
				...updates,
				updatedAt: (/* @__PURE__ */ new Date()).toISOString()
			};
			await storage.setItem("setting.json", next);
			return next;
		});
		writing$2 = operation.then(() => void 0, () => void 0);
		return operation;
	}
});
function valid(value, allowEmpty = false) {
	if (!value || typeof value !== "object" || Array.isArray(value)) return false;
	const entries = Object.entries(value);
	if (!allowEmpty && entries.length === 0) return false;
	return entries.every(([key, entry]) => {
		if (key === "administrators") return Array.isArray(entry) && entry.length <= 100 && entry.every((name) => typeof name === "string" && /^[a-z0-9][\w.-]{0,254}$/i.test(name.trim()));
		if (key === "autoMerge" || key === "autoArchiveWorkers" || key === "inboxPush") return typeof entry === "boolean";
		if (key === "inferred") return entry === "off" || entry === "observe" || entry === "auto";
		if (key === "models") return validModels(entry, allowEmpty);
		if (key === "workerPreset") return entry === null || typeof entry === "string" && entry.trim().length > 0;
		if (!Object.hasOwn(limits, key)) return false;
		const [min, max] = limits[key];
		return typeof entry === "number" && Number.isInteger(entry) && entry >= min && entry <= max;
	});
}
function validModels(value, allowLegacy = false) {
	if (!value || typeof value !== "object" || Array.isArray(value)) return false;
	const entries = Object.entries(value);
	const accepted = allowLegacy ? storedRoles : roles$1;
	return (allowLegacy || entries.length > 0) && entries.every(([role, model]) => accepted.includes(role) && validModel(model));
}
function validModel(value) {
	if (value === null) return true;
	if (!value || typeof value !== "object" || Array.isArray(value)) return false;
	const { provider, model, reasoningEffort } = value;
	return Object.keys(value).every((key) => key === "provider" || key === "model" || key === "reasoningEffort") && typeof provider === "string" && provider.trim().length > 0 && typeof model === "string" && model.trim().length > 0 && (reasoningEffort === void 0 || typeof reasoningEffort === "string" && reasoningEffort.trim().length > 0);
}
function normalizeModels(value) {
	const source = value ?? {};
	const { orchestrator = source.main, manager = source.project } = source;
	const models = {
		...source,
		orchestrator,
		manager
	};
	return Object.fromEntries(roles$1.map((role) => {
		const model = models[role];
		return [role, model ? {
			provider: model.provider,
			model: model.model,
			...model.reasoningEffort ? { reasoningEffort: model.reasoningEffort } : {}
		} : null];
	}));
}
function normalizeWorkerPreset(value) {
	if (typeof value !== "string") return null;
	const trimmed = value.trim();
	return trimmed.length > 0 ? trimmed : null;
}
function normalizeAdministrators(names) {
	const unique = /* @__PURE__ */ new Map();
	for (const entry of names) {
		const name = entry.trim();
		if (!unique.has(name.toLowerCase())) unique.set(name.toLowerCase(), name);
	}
	return [...unique.values()];
}
// src/service/administrator.ts
const CHANNEL_IDS = /* @__PURE__ */ new Set([
	"github",
	"gitlab",
	"feishu",
	"qq",
	"wechat",
	"ds-bot"
]);
const MAX_ADMINISTRATORS = 100;
const MAX_IDENTITY_LENGTH = 256;
function validChannelId(channelId) {
	return CHANNEL_IDS.has(channelId);
}
function normalizeEntries(identities) {
	if (!Array.isArray(identities) || identities.length > MAX_ADMINISTRATORS) throw new TypeError("invalid_administrators");
	const unique = /* @__PURE__ */ new Map();
	for (const raw of identities) {
		if (typeof raw !== "string") throw new TypeError("invalid_administrators");
		const name = raw.trim();
		if (!name || name.length > MAX_IDENTITY_LENGTH || /[\s,]/.test(name)) throw new TypeError("invalid_administrators");
		const identity = normalizeIdentity(name);
		if (!identity || identity.length > MAX_IDENTITY_LENGTH || /[\s,]/.test(identity)) throw new TypeError("invalid_administrators");
		if (!unique.has(identity)) unique.set(identity, name);
	}
	return [...unique.entries()].map(([identity, name]) => ({
		identity,
		name
	}));
}
const administrator = defineService({
	async list(channelId) {
		return (channelId ? await db.sourceAdmin.listByChannel(channelId) : await db.sourceAdmin.listAll()).map((row) => ({
			...row,
			enabled: Boolean(row.enabled)
		}));
	},
	async setForChannel(channelId, identities) {
		if (!validChannelId(channelId)) throw new TypeError("invalid_channel");
		const entries = normalizeEntries(identities);
		await db.sourceAdmin.replaceChannel(channelId, entries, (/* @__PURE__ */ new Date()).toISOString());
		return (await db.sourceAdmin.listByChannel(channelId)).map((row) => ({
			...row,
			enabled: Boolean(row.enabled)
		}));
	},
	async migrateLegacy(channelId, confirm) {
		if (!validChannelId(channelId)) throw new TypeError("invalid_channel");
		if (confirm !== true) throw new Error("confirmation_required");
		const legacy = (await setting.load()).administrators;
		const result = await db.sourceAdmin.importLegacy(channelId, legacy, (/* @__PURE__ */ new Date()).toISOString());
		return {
			channelId,
			legacyCount: legacy.length,
			...result
		};
	},
	async identities(channelId) {
		return db.sourceAdmin.listEnabledIdentities(channelId);
	},
	async isAdministrator(channelId, actor) {
		const normalized = normalizeIdentity(actor ?? "");
		if (!normalized) return false;
		return (await db.sourceAdmin.listEnabledIdentities(channelId)).includes(normalized);
	}
});
// src/server/routes/administrator.get.ts
var administrator_get_default = defineHandler(async () => administrator.list());
// src/server/routes/administrator.migrate.post.ts
var administrator_migrate_post_default = defineHandler(async (event) => {
	const body = await readBody(event);
	if (!body || typeof body !== "object" || Array.isArray(body) || typeof body.channelId !== "string" || body.confirm !== true || Object.keys(body).some((key) => key !== "channelId" && key !== "confirm")) throw new HTTPError({
		status: 400,
		message: "confirmation_required"
	});
	try {
		return await administrator.migrateLegacy(body.channelId, body.confirm);
	} catch (error) {
		if (error instanceof TypeError) throw new HTTPError({
			status: 400,
			message: error.message
		});
		if (error instanceof Error && error.message === "confirmation_required") throw new HTTPError({
			status: 400,
			message: "confirmation_required"
		});
		throw error;
	}
});
// src/service/model-catalog.ts
const modelCatalog = defineService({ async list() {
	const ctx = getServerContext(server);
	const llm = ctx.get("llm");
	const defaultModel = ctx.get("agentDefaultModel");
	if (!llm || !defaultModel) throw new Error("llm_unavailable");
	const entries = await Promise.all(llm.listProviders().map(async (provider) => {
		try {
			const models = await llm.listModels(provider.id);
			return { group: {
				id: provider.id,
				name: provider.name,
				models: await Promise.all(models.map(async (model) => {
					const resolved = await llm.resolveModelInfo(provider.id, model.id);
					const reasoning = resolved.reasoning === void 0 ? void 0 : {
						efforts: resolved.reasoning.efforts.map((effort) => ({
							id: effort.id,
							name: effort.name,
							...effort.description === void 0 ? {} : { description: effort.description }
						})),
						...resolved.reasoning.defaultEffort === void 0 ? {} : { defaultEffort: resolved.reasoning.defaultEffort }
					};
					return {
						id: model.id,
						name: model.name,
						...model.description === void 0 ? {} : { description: model.description },
						...reasoning === void 0 ? {} : { reasoning },
						...model.badge === void 0 ? {} : { badge: model.badge }
					};
				}))
			} };
		} catch (error) {
			return { failure: {
				id: provider.id,
				name: provider.name,
				message: error instanceof Error ? error.message : String(error)
			} };
		}
	}));
	const groups = entries.flatMap((entry) => "group" in entry ? entry.group.models.length > 0 ? [entry.group] : [] : []);
	return {
		default: { ...defaultModel.currentSelection() },
		routableProviders: groups.map((group) => group.id),
		groups,
		failures: entries.flatMap((entry) => "failure" in entry ? [entry.failure] : [])
	};
} });
// src/server/routes/agent.model.catalog.get.ts
var agent_model_catalog_get_default = defineHandler(async () => modelCatalog.list());
// src/server/routes/agent.model.get.ts
var agent_model_get_default = defineHandler(async () => (await setting.load()).models);
// src/storage/orchestrator.ts
let access = Promise.resolve();
/** 主编排会话 ID 只有一个键：并发的原子写入在 Windows 上会互相撞 rename，串行化它的读写。 */
function orchestratorId(operation) {
	const result = access.then(operation, operation);
	access = result.then(() => void 0, () => void 0);
	return result;
}
// src/service/role-model.ts
const roleModel = defineService({
	async resolve(model) {
		const llm = getServerContext(server).get("llm");
		if (!llm) throw new Error("llm_unavailable");
		const value = await llm.resolveCallConfig({
			provider: model.provider,
			model: model.model,
			...model.reasoningEffort ? { reasoningEffort: ReasoningEffortId(model.reasoningEffort) } : {}
		});
		return {
			provider: value.provider,
			model: value.model,
			...value.reasoningEffort ? { reasoningEffort: value.reasoningEffort } : {}
		};
	},
	async initialize(agent, model) {
		if (!model) return;
		if (agent.session.requestHeader() || agent.session.snapshotEvents().some((event) => event.type === "model/selection")) return;
		const ctx = getServerContext(server);
		const selected = await roleModel.resolve(model);
		agent.session.append("model/selection", selected);
		let initial = true;
		let assembled;
		agent.ctx.effect(() => {
			const disposers = [
				agent.ctx.on("system-prompt/assemble", async (_assembly, _context, next) => {
					const selection = initial ? selected : void 0;
					const result = await next();
					assembled = selection;
					return selection ? {
						...result,
						variables: {
							...result.variables,
							provider: selection.provider,
							model: selection.model
						}
					} : result;
				}, { prepend: true }),
				agent.ctx.on("agent/request", async (_payload, next) => {
					const result = await next();
					if (!assembled) return result;
					const { reasoningEffort: _inherited, ...rest } = result;
					return {
						...rest,
						...assembled
					};
				}, { prepend: true }),
				ctx.on("session/event", (session, event) => {
					if (session === agent.session && (event.type === "request/header" || event.type === "model/selection")) initial = false;
				})
			];
			return () => disposers.forEach((dispose) => dispose());
		});
		await getServerContext(server).get("sessionPersistence")?.flush();
	},
	async apply(role, model) {
		if (!model) return;
		const ctx = getServerContext(server);
		const selected = await roleModel.resolve(model);
		let changed = false;
		for (const id of await roleSessionIds(role)) {
			const sessionId = SessionId(id);
			if (ctx.workspaceRegistry.archivedSessionIds.includes(sessionId)) continue;
			try {
				let agent = ctx.agents.get(sessionId);
				if (!agent) {
					const resolved = await ctx.sessionController.resolveAgent(sessionId);
					if ("error" in resolved) continue;
					agent = resolved.agent;
				}
				const current = agent.model.current();
				if (current && current.provider === selected.provider && current.model === selected.model && current.reasoningEffort === selected.reasoningEffort) continue;
				agent.model.select(selected);
				changed = true;
			} catch (error) {
				ctx.logger.warn("supermesh: role model apply skipped for %s: %s", id, error instanceof Error ? error.message : String(error));
			}
		}
		if (changed) await ctx.get("sessionPersistence")?.flush();
	}
});
async function roleSessionIds(role) {
	if (role === "observer") return [];
	if (role === "orchestrator") {
		const id = await orchestratorId(() => storage.getItem("orchestrator.id"));
		return id ? [id] : [];
	}
	if (role === "manager") return (await db.project.listAll()).flatMap((project) => project.orchestratorSessionId ? [project.orchestratorSessionId] : []);
	if (role === "supervisor") return (await db.supervisor.listActive()).flatMap((supervisor) => supervisor.sessionId ? [supervisor.sessionId] : []);
	return db.worker.listCurrentSessionIds();
}
// src/server/routes/agent.model.patch.ts
const roles = [
	"orchestrator",
	"manager",
	"supervisor",
	"worker",
	"observer"
];
var agent_model_patch_default = defineHandler(async (event) => {
	const body = await readBody(event);
	if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).some((key) => ![
		"role",
		"provider",
		"model",
		"reasoningEffort"
	].includes(key)) || !roles.includes(body.role) || typeof body.provider !== "string" || typeof body.model !== "string" || body.reasoningEffort !== void 0 && typeof body.reasoningEffort !== "string") throw new HTTPError({
		status: 400,
		message: "invalid_agent_model"
	});
	const provider = body.provider.trim();
	const name = body.model.trim();
	const effort = body.reasoningEffort?.trim() ?? "";
	if ((provider || name || effort) && !(provider && name)) throw new HTTPError({
		status: 400,
		message: "invalid_agent_model"
	});
	const entry = provider && name ? {
		provider,
		model: name,
		...effort ? { reasoningEffort: effort } : {}
	} : null;
	if (entry) try {
		await roleModel.resolve(entry);
	} catch (error) {
		throw new HTTPError({
			status: 400,
			message: `unresolved_agent_model: ${error instanceof Error ? error.message : String(error)}`
		});
	}
	const models = {
		...(await setting.load()).models,
		[body.role]: entry
	};
	const saved = await setting.save({ models });
	await roleModel.apply(body.role, entry).catch(() => void 0);
	return saved.models;
});
// src/channel/_shared/admission.ts
/**
* 准入只回答「这条消息能不能进流程」，强度回答「它算不算开工请求」。
* 订阅话题上的消息按官方语义绕过准入：不查 @、不查发送者、不受 inferred 档位影响，只排除我们自己发的那条。
* 没 @ bot 的消息最多是 inferred 候选，只有管理员点名或已订阅话题上的跟进才是 explicit。
* 自己新开的 issue 是 self：只说明这是自己在别的仓库开的活，不表示有人批准过。
*/
function channelTriggerStrength(input) {
	const outcome = evaluate(input);
	return "strength" in outcome ? outcome.strength : null;
}
/** 被准入拒绝的原因码，用于把「消息被静默丢弃」变成可诊断的痕迹。 */
function channelTriggerRejection(input) {
	const outcome = evaluate(input);
	return "reason" in outcome ? outcome.reason : null;
}
function evaluate(input) {
	if (input.self) return input.kind === "open" && input.issue && !input.subscribed ? { strength: "self" } : { reason: "self_actor" };
	if (input.subscribed) return { strength: input.human && input.admin ? "explicit" : "inferred" };
	if (!input.human) return { reason: "bot_actor" };
	if (input.historical) return { reason: "historical" };
	if (!input.admin) return { reason: "not_administrator" };
	if (input.ignored && !input.mentioned) return { reason: "ignored_thread" };
	if (input.mentioned) return { strength: "explicit" };
	return input.kind === "open" && input.inferred !== "off" ? { strength: "inferred" } : { reason: "not_mentioned" };
}
/** 已投递的触发按当前事实判强度，供收件箱与建票闸使用；机器人不授予开工权限，只有自己新开的 issue 例外（self）。 */
function triggerStrengthOf(input) {
	if (input.self) return input.kind === "open" && input.issue && !input.subscribed ? "self" : "inferred";
	return input.human && input.admin && (input.mentioned || input.subscribed) ? "explicit" : "inferred";
}
/**
* 建票闸挑触发：先按发生时间，同一时刻优先真正点名的那条。
* issue 正文和它的评论可能落在同一秒，不点名的那条不是开工请求。
*/
function latestTrigger(rows) {
	const human = rows.filter((row) => row.human === 1);
	return [...human.length ? human : rows].sort((left, right) => right.at.localeCompare(left.at) || right.mentioned - left.mentioned || right.id.localeCompare(left.id))[0];
}
/**
* 建票闸：没有触发来源（人工建票）放行，inferred 候选只有 auto 模式才允许开票；
* self 是自己开的活，不等于 explicit，也不受 inferred 档位限制。
* authorized 表示调用方带来了经数据校验的管理员开工指令，按 explicit 处理。
*/
function ticketAllowed(strength, inferred, authorized = false) {
	if (authorized) return true;
	return strength !== "inferred" || inferred === "auto";
}
/**
* authorizedBy 只在「当前闸门本来会拒绝」时才需要校验：
* explicit、self、inferred=auto 与无触发本来就放行，多传的名字直接忽略，不能让建票失败。
*/
function ticketAuthorizationRequired(strength, inferred) {
	return strength !== void 0 && !ticketAllowed(strength, inferred);
}
/**
* 进流程不等于被点名。没 @ bot 的消息只是时间线记录：可以分诊，但不建票、不派工、也不在渠道上发言。
* 只有明确 @、或者这条话题已经被票订阅（人在跟进已有任务）才算在跟 bot 说话。
*/
function addressedToBot(input) {
	return input.mentioned || input.subscribed;
}
// src/channel/_shared/thread-id.ts
const GITHUB_THREAD = /^github:([a-z0-9._-]+\/[a-z0-9._-]+):([1-9]\d*)$/;
const GITLAB_THREAD = /^gitlab:(https?:\/\/[^/\s]+)((?:\/\w[\w.-]*){2,}):(issue|pull):([1-9]\d*)$/;
/**
* 从 threadId 推导占位话题。auto 准入靠它登记本地还没记录的话题；
* 采集侧之后按同一个 id/refId 写真实元数据，不会多出第二条。
*/
function placeholderThread(id, at) {
	const github = GITHUB_THREAD.exec(id);
	if (github) {
		const repository = github[1];
		const number = github[2];
		return {
			id,
			channelId: "github",
			projectId: null,
			refId: `${repository}:${number}`,
			kind: "issue",
			title: `#${number}`,
			url: `https://github.com/${repository}/issues/${number}`,
			createdAt: at,
			updatedAt: at,
			triage: "pending",
			triagedAt: null
		};
	}
	const gitlab = GITLAB_THREAD.exec(id);
	if (gitlab) {
		const source = `${gitlab[1]}${gitlab[2]}`;
		const kind = gitlab[3];
		const number = gitlab[4];
		return {
			id,
			channelId: "gitlab",
			projectId: null,
			refId: `${source}:${kind}:${number}`,
			kind,
			title: `${kind === "issue" ? "#" : "!"}${number}`,
			url: `${source}/${kind === "issue" ? "issues" : "merge_requests"}/${number}`,
			createdAt: at,
			updatedAt: at,
			triage: "pending",
			triagedAt: null
		};
	}
	return null;
}
// src/channel/ds-bot/questions.ts
function questionCall({ question, detail, options, multiSelect, allowCustom }, tools) {
	const direct = tools.some((tool) => tool.name === "ask_user");
	if (!direct && !tools.some((tool) => tool.name === "run_code")) return;
	if (!options?.length || options.length > 6 || !question.trim()) return;
	const labels = new Set(options.map((option) => option.label.trim()));
	if (labels.has("") || labels.size !== options.length) return;
	const args = JSON.stringify({
		question,
		detail,
		options,
		multiSelect,
		allowCustom
	});
	return {
		type: "tool-call",
		id: ToolCallId(`toolu_mesh_${randomUUID().replaceAll("-", "")}`),
		name: direct ? "ask_user" : "run_code",
		arguments: direct ? args : JSON.stringify({
			description: "向用户提问",
			code: `await tools.ask_user(${args})`
		})
	};
}
function* questionStream(block) {
	yield {
		type: "block-start",
		index: 0,
		blockType: "tool-call"
	};
	yield {
		type: "tool-call-delta",
		index: 0,
		id: block.id,
		name: block.name,
		argumentsDelta: block.arguments
	};
	yield {
		type: "block-end",
		index: 0,
		block
	};
	yield {
		type: "finish",
		reason: { kind: "tool-calls" }
	};
}
function questionId(chatId, callId, id) {
	if (/^toolu_mesh_[\da-f]{32}(?::ptc:1)?$/.test(callId) && typeof id === "string" && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(id)) return `question:${chatId}:${callId}:${id}`;
}
function questionReceipt(chatId, block, card) {
	const callId = block.name === "run_code" ? `${block.id}:ptc:1` : block.id;
	if (card?.callId === callId) return questionId(chatId, callId, card.id);
}
function record$1(value) {
	return !!value && typeof value === "object" && !Array.isArray(value);
}
function questionAnswer(chatId, source, text) {
	if (source.kind !== "user-question-reply" || source.outcome !== "answered" || typeof source.callId !== "string" || source.rpcId !== void 0 && (typeof source.rpcId !== "string" || !source.rpcId.trim() || /^(?:im|api):/.test(source.rpcId.trim())) || source.coordDirectContinuation || source.coordDiscardContinuation) return;
	let body;
	try {
		body = JSON.parse(text);
	} catch {
		return;
	}
	if (!record$1(body) || body.kind !== "answer_to_pending_question" || body.tool !== "ask_user" || body.callId !== source.callId || !Array.isArray(body.questions) || body.questions.length !== 1 || !Array.isArray(body.answers) || body.answers.length !== 1) return;
	const question = body.questions[0];
	const answer = body.answers[0];
	if (!record$1(question) || !record$1(answer) || question.id !== answer.id || !Array.isArray(question.options) || !Array.isArray(answer.selected) || answer.custom !== void 0 && typeof answer.custom !== "string") return;
	const replyToMessageId = questionId(chatId, source.callId, question.id);
	const labels = new Set(question.options.map((option) => record$1(option) && option.label));
	if (!replyToMessageId || !answer.selected.every((label) => typeof label === "string" && labels.has(label)) || answer.selected.length > 1 && question.multiSelect !== true) return;
	const value = [...answer.selected, answer.custom].filter(Boolean).join("\n").trim();
	if (value) return {
		replyToMessageId,
		text: value,
		nativeAnswer: true
	};
}
// src/channel/ds-bot/inbound.ts
function dsBotQuoteKey(chatId, text) {
	return `quote:${chatId}:${createHash("sha256").update(text.replace(/\r\n/g, "\n").trim()).digest("hex")}`;
}
function quotedReply(chatId, text) {
	const lines = text.split(/\r?\n/);
	const end = lines.findIndex((line) => !/^>(?: |$)/.test(line));
	if (end <= 0 || lines[end].trim()) return;
	const quote = lines.slice(0, end).map((line) => line.slice(2)).join("\n");
	const body = lines.slice(end).join("\n").trim();
	return {
		replyToMessageId: dsBotQuoteKey(chatId, quote),
		text: body.startsWith(">") ? "" : body
	};
}
function parseDsBotChatId(chatId) {
	const [kind, botId, roomId, extra] = chatId.split(":");
	if (!botId || extra !== void 0 || /\s/.test(chatId)) return;
	if (kind === "dm" && roomId === void 0) return {
		scope: "direct",
		botId
	};
	if (kind === "work" && roomId) return {
		scope: "direct",
		botId,
		workId: roomId
	};
	if (kind === "room" && roomId) return {
		scope: "group",
		botId,
		roomId
	};
}
function isRecord$2(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
function dsBotTurn(messages, claimed) {
	const inputs = [];
	for (let i = messages.length - 1; i >= 0; i--) {
		const message = messages[i];
		if (message.role === "assistant" || message.role === "tool") break;
		if (message.role !== "user" || !message.id || !claimed.has(message.id) || !isRecord$2(message.source)) continue;
		const source = message.source;
		if (source.kind === "user" || source.kind === "user-question-reply") {
			const text = message.content.filter((block) => block.type === "text").map((block) => block.text).join("\n").trim();
			inputs.push({
				source,
				id: message.id,
				text
			});
		} else if (source.kind === "bot" && (source.role === "room" || source.role === "request")) inputs.push({
			source,
			id: message.id,
			text: ""
		});
	}
	return { inputs: inputs.reverse() };
}
function localOrigin(value) {
	return value.principal === void 0 && value.via === void 0 && value.imOrigin === void 0 && value.senderSessionId === void 0 && value.botId === void 0 && value.work === void 0 && value.askedBy === void 0 && value.resultRef === void 0 && value.taskId === void 0 && (value.rpcId === void 0 || typeof value.rpcId === "string" && !/^(?:im|api):/.test(value.rpcId.trim()));
}
function addressedText(text, refs, members, target) {
	if (!Array.isArray(refs)) return;
	let addressed = false;
	let mentionedOthers = false;
	let prefixEnd = 0;
	for (const ref of refs) {
		if (!isRecord$2(ref)) continue;
		const { botId, start, end } = ref;
		if (typeof botId !== "string" || !members.includes(botId) || typeof start !== "number" || !Number.isInteger(start) || text[start] !== "@" || typeof end !== "number" || !Number.isInteger(end) || end <= start + 1 || end > text.length) continue;
		if (botId === target) {
			addressed = true;
			if (start === 0) prefixEnd = end;
		} else mentionedOthers = true;
	}
	if (addressed) return {
		text: text.slice(prefixEnd).trim() || text,
		mentionedBot: true,
		mentionedOthers
	};
}
function localUserLine(record) {
	if (!isRecord$2(record) || record.who !== "User" || record.kind !== void 0 || record.event !== void 0 || record.schedule || record.route !== void 0 || !localOrigin(record)) return;
	const { seq, messageId, rpcId, text, time, mentionRefs } = record;
	if (typeof seq !== "number" || !Number.isSafeInteger(seq) || seq < 1 || typeof text !== "string" || !text.trim() || typeof time !== "number" || !Number.isFinite(new Date(time).getTime())) return;
	const msg = typeof messageId === "string" ? messageId.trim() : "";
	const rpc = typeof rpcId === "string" ? rpcId.trim() : "";
	return {
		seq,
		text,
		time,
		mentionRefs,
		msg,
		rpc,
		keys: [msg && `msg:${msg}`, rpc && `rpc:${rpc}`].filter(Boolean)
	};
}
function invitedByDefault(botId, room) {
	return room.mode === "everyone" || room.mode === "admin" && (!room.admin || !room.members.includes(room.admin) || room.admin === botId);
}
const everyoneMention = /(?:^|[^\w./])@(?:all|everyone|所有人|全体)(?![\w/\\-]|\.[\w-])/i;
function observeDsBotLine(botId, room, record) {
	if (invitedByDefault(botId, room)) return;
	const line = localUserLine(record);
	if (!line?.rpc || !room.members.includes(botId) || !Array.isArray(line.mentionRefs) || line.mentionRefs.length) return;
	const { seq, text, time, msg, rpc, keys } = line;
	const chatId = `room:${botId}:${room.id}`;
	if (everyoneMention.test(text) || quotedReply(chatId, text) || room.isCancelled?.(msg, rpc) || !room.records.includes(record)) return;
	for (const row of room.records) {
		if (!isRecord$2(row)) continue;
		if (row.event === "supersede" && row.targetSeq === seq) return;
		if (typeof row.seq === "number" && row.seq < seq && (row.rpcId === rpc || msg && row.messageId === msg) && localUserLine(row)) return;
	}
	return {
		senderId: `ds-bot:${botId}:user`,
		senderName: "DS Bot 用户",
		scope: "group",
		chatId,
		chatTitle: room.name,
		messageId: `${chatId}:${keys[0]}`,
		createdAt: new Date(time).toISOString(),
		text,
		mentionedBot: false
	};
}
function normalizeDsBotInbound(botId, turn, room) {
	const actor = {
		senderId: `ds-bot:${botId}:user`,
		senderName: "DS Bot 用户"
	};
	const messages = [];
	if (!room) {
		const chatId = `dm:${botId}`;
		for (const { source, id, text } of turn.inputs) {
			if (!localOrigin(source) || source.form !== void 0 || source.role !== void 0 || source.roomId !== void 0 || !text) continue;
			const base = {
				...actor,
				chatId,
				messageId: `${chatId}:${id}`,
				mentionedBot: false,
				createdAt: (/* @__PURE__ */ new Date()).toISOString()
			};
			if (source.kind === "user-question-reply") {
				const answer = questionAnswer(chatId, source, text);
				if (answer) messages.push({
					...base,
					scope: "direct",
					...answer
				});
			} else if (source.kind === "user" && typeof source.rpcId === "string" && source.rpcId.trim()) messages.push({
				...base,
				scope: "direct",
				text,
				...quotedReply(chatId, text)
			});
		}
		return messages.length ? messages : void 0;
	}
	if (!room.members.includes(botId)) return;
	const deliveries = turn.inputs.filter(({ source }) => source.kind === "bot" && source.form === "relay" && source.role === "room" && source.roomId === room.id && source.userOriginated === true && localOrigin(source) && !source.silent && !source.deferred && !source.retried && !source.resumed && !source.resumedUpstream);
	if (!deliveries.length) return;
	const identities = /* @__PURE__ */ new Set();
	const sequences = /* @__PURE__ */ new Set();
	for (const { source } of deliveries) {
		if (Array.isArray(source.roomMessageIdentities)) for (const key of source.roomMessageIdentities) identities.add(key);
		if (Array.isArray(source.ledgerDispatchSeqs)) for (const seq of source.ledgerDispatchSeqs) sequences.add(seq);
	}
	if (!identities.size && !sequences.size) return;
	const deliveryContexts = deliveries.map(({ source }) => {
		const keys = /* @__PURE__ */ new Set();
		const seqs = /* @__PURE__ */ new Set();
		if (Array.isArray(source.roomMessageIdentities)) for (const key of source.roomMessageIdentities) keys.add(String(key));
		if (Array.isArray(source.ledgerDispatchSeqs)) {
			for (const seq of source.ledgerDispatchSeqs) if (typeof seq === "number") seqs.add(seq);
		}
		return {
			keys,
			seqs,
			round: typeof source.exchangeId === "string" ? room.roundContext?.(source.exchangeId) : void 0
		};
	});
	const chatId = `room:${botId}:${room.id}`;
	const superseded = new Set(room.records.flatMap((row) => isRecord$2(row) && row.event === "supersede" ? [row.targetSeq] : []));
	const admitted = /* @__PURE__ */ new Set();
	for (const row of room.records) {
		const record = localUserLine(row);
		if (!record || superseded.has(record.seq)) continue;
		const { seq, msg, rpc, keys, text, time } = record;
		if (!sequences.has(seq) && !keys.some((key) => identities.has(key)) || keys.some((key) => admitted.has(key)) || room.isCancelled?.(msg, rpc)) continue;
		const addressed = addressedText(text, record.mentionRefs, room.members, botId);
		const reply = quotedReply(chatId, addressed?.text ?? text);
		const invited = Array.isArray(record.mentionRefs) && (everyoneMention.test(text) || !record.mentionRefs.length && invitedByDefault(botId, room));
		if (!addressed && !reply && !invited) continue;
		if (reply && Array.isArray(record.mentionRefs)) {
			const offset = text.lastIndexOf(reply.text);
			for (const ref of record.mentionRefs) if (isRecord$2(ref) && ref.start === offset && typeof ref.end === "number" && ref.botId === botId) reply.text = text.slice(ref.end).trim();
			if (record.mentionRefs.some((ref) => isRecord$2(ref) && ref.botId !== botId && typeof ref.start === "number" && ref.start >= offset)) continue;
		}
		for (const key of keys) admitted.add(key);
		const round = deliveryContexts.find(({ keys: deliveryKeys, seqs: deliverySeqs }) => deliverySeqs.has(seq) || keys.some((key) => deliveryKeys.has(key)))?.round;
		messages.push({
			...actor,
			text,
			mentionedBot: invited,
			...addressed,
			...reply,
			scope: "group",
			chatId,
			chatTitle: room.name,
			messageId: `${chatId}:${keys[0] ?? seq}`,
			createdAt: new Date(time).toISOString(),
			...round ? { round } : {}
		});
	}
	return messages;
}
// src/channel/ds-bot/history.ts
function record(value) {
	return !!value && typeof value === "object" && !Array.isArray(value);
}
function selectHistory(items, { chatId, mode, messageId, limit = 50 }) {
	if (mode === "thread") return items;
	if (mode === "around") {
		const anchor = items.findIndex((item) => item.messageId === messageId);
		if (anchor < 0) return [];
		const start = Math.max(0, Math.min(anchor - Math.floor(limit / 2), items.length - limit));
		return items.slice(start, start + limit);
	}
	if (mode === "parent" && messageId?.startsWith(`quote:${chatId}:`)) {
		const matches = items.filter((item) => dsBotQuoteKey(chatId, item.text) === messageId);
		return matches.length === 1 ? matches : [];
	}
	return items.filter((item) => item.messageId === messageId);
}
function groupHistoryLines(rt, room, botId) {
	const chatId = `room:${botId}:${room.id}`;
	const book = `group-${room.id}`;
	const records = rt.ledger.records(book);
	const excluded = /* @__PURE__ */ new Set();
	const cancelled = /* @__PURE__ */ new Set();
	function cancel(row) {
		if (!record(row)) return;
		for (const key of ["rpcId", "messageId"]) {
			const id = row[key];
			if (typeof id === "string" && id.trim()) cancelled.add(`${key}:${id.trim()}`);
		}
	}
	for (const row of records) {
		if (!record(row)) continue;
		if (row.event === "supersede" && typeof row.targetSeq === "number") excluded.add(row.targetSeq);
		if (row.event !== "dispatched" || row.all !== true || row.cancelled !== true) continue;
		cancel(row);
		if (typeof row.targetSeq === "number") {
			excluded.add(row.targetSeq);
			cancel(rt.ledger.record(book, row.targetSeq));
		}
	}
	const items = /* @__PURE__ */ new Map();
	const sessionId = rt.sessionOfRoom(room);
	for (const line of rt.filterGroupLines(room.id, records)) {
		const { seq, time, route, botId: sender } = line;
		if (typeof seq !== "number" || !Number.isSafeInteger(seq) || seq < 1 || excluded.has(seq) || typeof time !== "number" || !Number.isFinite(new Date(time).getTime()) || !rt.ledger.isPersisted(book, line) || line.event !== void 0 || line.kind !== void 0 || line.schedule || line.principal || line.via || line.imOrigin || line.senderSessionId || line.private || line.privacyScoped || line.taskId || line.work || line.roomId && line.roomId !== room.id) continue;
		let messageId = `${chatId}:${seq}`;
		let senderId = `ds-bot:${botId}:user`;
		let senderName = "DS Bot 用户";
		if (sender === void 0) {
			if (line.who !== "User" || route !== void 0) continue;
			const inboxId = typeof line.messageId === "string" ? line.messageId.trim() : "";
			const rpcId = typeof line.rpcId === "string" ? line.rpcId.trim() : "";
			if (/^(?:im|api):/.test(rpcId) || cancelled.has(`messageId:${inboxId}`) || cancelled.has(`rpcId:${rpcId}`)) continue;
			if (inboxId || rpcId) messageId = `${chatId}:${inboxId ? `msg:${inboxId}` : `rpc:${rpcId}`}`;
		} else {
			if (typeof sender !== "string" || route != null && (!record(route) || route.kind !== "visible" && route.kind !== "note")) continue;
			const bot = rt.botOf(sender);
			if (!bot || bot.private || bot.privacy) continue;
			senderId = `ds-bot:${botId}:bot:${sender}`;
			senderName = rt.redactGroupVault(sessionId, rt.redactSecrets(bot.name));
		}
		const text = rt.projectRoomLine(room, line).text;
		if (typeof text !== "string" || !text.trim()) continue;
		items.set(messageId, {
			seq,
			item: {
				messageId,
				senderId,
				senderName,
				isBot: sender !== void 0,
				text: rt.redactGroupVault(sessionId, rt.redactSecrets(text)),
				createdAt: new Date(time).toISOString()
			}
		});
	}
	return [...items.values()].sort((a, b) => a.seq - b.seq);
}
function groupHistory(rt, room, botId) {
	return groupHistoryLines(rt, room, botId).map((row) => row.item).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
// src/channel/ds-bot/notice.ts
const notices = /* @__PURE__ */ new Map();
function registerDirectNotices(ctx) {
	ctx.on("agent/pre-step", async ({ agent, messages }, next) => {
		const notice = messages.length === 1 && notices.get(messages[0].id);
		if (!notice || notice.sessionId !== agent.session.id) return next();
		notice.commit();
		return { kind: "reject" };
	}, { prepend: true });
}
async function sendDirectNotice(rt, botId, text, signal, inboxId, revalidate) {
	const sessionId = rt.chatOf(botId);
	const exchangeId = `supermesh:notice:${inboxId}`;
	return rt.withSessionLease(sessionId, async () => {
		const agent = await rt.resolveAgent(sessionId);
		const { session } = agent;
		const bot = rt.botOf(botId);
		signal?.throwIfAborted();
		if (!bot || session.id !== sessionId || rt.chatOf(botId) !== sessionId || !revalidate()) throw new ChannelError("delivery_superseded");
		const message = createUserMessage({
			source: {
				kind: "bot",
				form: "relay",
				role: "post",
				senderName: bot.name,
				senderSessionId: botId,
				exchangeId
			},
			content: [{
				type: "text",
				text: rt.redactSecrets(text)
			}]
		});
		const receipt = Promise.withResolvers();
		notices.set(message.id, {
			sessionId,
			commit() {
				if (signal?.aborted || !revalidate()) {
					receipt.reject(new ChannelError("delivery_superseded"));
					return;
				}
				session.append("user/message", message, { surfaceOp: "append" });
				receipt.resolve();
			}
		});
		try {
			agent.followup(message);
			const idle = agent.whenIdle().then(() => {
				throw new ChannelError("transport_unknown");
			});
			await Promise.race([receipt.promise, idle]);
			await rt.ctx.sessions.flush(session);
			return { remoteId: `post:${exchangeId}` };
		} finally {
			notices.delete(message.id);
		}
	});
}
// src/channel/ds-bot/profile.ts
const meshProfile = {
	role: "Engineering delivery",
	instructions: "管理所有工作区的工程任务，协调跨项目开发与交付。持续跟进 GitHub / GitLab 上的 Issue、PR、MR 和 CI，分派开发任务、追踪进度、处理阻塞，直到交付完成。"
};
const previousProfiles = [{
	role: "项目交付",
	instructions: "我通过 Supermesh 接手工程事项，协调问题排查和代码修改。我会跟进 GitHub PR、GitLab MR 和 CI 结果，在原对话中汇报进度。"
}, {
	role: "Workspaces·GitHub/GitLab",
	instructions: "受 DSH Superagent 启发，管理所有 DSH 工作区，打通 DS Bot、GitHub、GitLab 等渠道。查项目进度、跨工作区分派任务、跟进 Issue、PR 或 MR，通过 Supermesh 协调各工作区的智能体，在原会话或对应的讨论中追问细节、汇报进度和结果。"
}];
function meshProfilePatch(bot) {
	const role = !bot.role?.trim() || previousProfiles.some((profile) => bot.role === profile.role);
	const instructions = !bot.instructions?.trim() || previousProfiles.some((profile) => bot.instructions === profile.instructions);
	if (!role && !instructions) return;
	return {
		...role && { role: meshProfile.role },
		...instructions && { instructions: meshProfile.instructions }
	};
}
// src/channel/ds-bot/relay.ts
function relayArgs(id, name, args) {
	if (name !== "run_code" || !/^toolu_relay_[\da-f]{32}$/.test(id)) return args;
	const round = /\((\d+-[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12})\)/.exec(args)?.[1];
	if (!round) return args;
	const description = `Relay the group chat to its Bots (${round})`;
	const call = `await tools.group_relay({ roundId: "${round}" })`;
	const encode = (code) => JSON.stringify({
		description,
		code,
		timeoutMs: 6e5
	});
	return args === encode(`return ${call}`) ? encode(`inspect(${call})`) : args;
}
async function* relayStream(stream) {
	for await (const chunk of stream) if (chunk.type === "tool-call-delta") {
		const argumentsDelta = relayArgs(chunk.id, chunk.name, chunk.argumentsDelta);
		yield argumentsDelta === chunk.argumentsDelta ? chunk : {
			...chunk,
			argumentsDelta
		};
	} else if (chunk.type === "block-end" && chunk.block.type === "tool-call") {
		const block = chunk.block;
		const args = relayArgs(block.id, block.name, block.arguments);
		yield args === block.arguments ? chunk : {
			...chunk,
			block: {
				...block,
				arguments: args
			}
		};
	} else yield chunk;
}
// src/channel/ds-bot/driver.ts
const owner = "dsh-supermesh";
const route = {
	provider: "supermesh",
	model: "mesh"
};
const modelRef = `${route.provider}/${route.model}`;
const creation = new AsyncLocalStorage();
let host;
let binding;
let creating;
function supportsBridge(candidate) {
	const rt = candidate?.rt;
	return !!rt?.state?.bots && !!rt.state.rooms && [
		candidate.resolveSessionContext,
		rt.readOnly,
		rt.createBot,
		rt.updateBot,
		rt.findBot,
		rt.dropCatalog,
		rt.resolveWork,
		rt.cachedCatalog,
		rt.resolveAgent,
		rt.withSessionLease,
		rt.ctx?.sessions?.flush,
		rt.botOf,
		rt.localAgentOf,
		rt.chatOf,
		rt.chatOwners?.get,
		rt.taskOwners?.has,
		rt.groupOwners?.get,
		rt.roomWaiters?.get,
		rt.roomOf,
		rt.onRoomLine,
		rt.sessionOfRoom,
		rt.deletingRooms?.has,
		rt.ledger?.records,
		rt.ledger?.record,
		rt.ledger?.isPersisted,
		rt.ledger?.written,
		rt.ledger?.hasAnchor,
		rt.captureImOrigin,
		rt.roomHasImOrigin,
		rt.isRoomIdentityCancelled,
		rt.originalSessionId,
		rt.ownRequest,
		rt.redactSecrets,
		rt.redactGroupVault,
		rt.postRoomStep,
		rt.postToRoom
	].every((method) => typeof method === "function");
}
function linkedToIm(rt, target, id) {
	return Object.values(rt.state.im?.connections ?? {}).some((connection) => target === "botId" && connection.botId === id || Object.values(connection.chats ?? {}).some((chat) => chat.target?.[target] === id));
}
function availableBot(rt, botId) {
	const bot = rt.botOf(botId);
	if (rt.readOnly() !== void 0 || bot?.createdBy !== owner || bot.model !== modelRef || bot.private || bot.privacy || rt.localAgentOf(bot) || linkedToIm(rt, "botId", botId)) return;
	return bot;
}
function isDsBotAvailable() {
	return !!host && host.rt.readOnly() === void 0;
}
async function createMeshBot(name = "Mesh") {
	const current = host;
	if (!current || current.rt.readOnly() !== void 0) throw new ChannelError("not_logged_in");
	const { rt } = current;
	let bot = Object.values(rt.state.bots).find((bot) => bot.createdBy === owner);
	if (!bot || creating) {
		if (!creating && rt.findBot(name)) throw new ChannelError("bot_name_taken");
		creating ??= creation.run(current, () => rt.createBot({
			name,
			...meshProfile,
			createdBy: owner,
			model: modelRef,
			effort: null,
			agentPreset: null
		})).finally(() => {
			creating = void 0;
		});
		try {
			bot = await creating;
		} catch {
			throw new ChannelError("bot_create_failed");
		}
	}
	if (current !== host || !availableBot(rt, bot.id)) throw new ChannelError("not_found");
	return {
		botId: bot.id,
		botName: bot.name
	};
}
async function deleteMeshBot(botId) {
	const rt = host?.rt;
	if (!rt || rt.readOnly() !== void 0 || typeof rt.deleteBot !== "function" || typeof rt.isMain !== "function") throw new ChannelError("mesh_bot_unavailable");
	if (availableBot(rt, botId)?.id !== botId) throw new ChannelError("mesh_bot_changed");
	if (rt.isMain(botId)) throw new ChannelError("mesh_bot_main");
	await rt.deleteBot(botId);
}
function listDsBots() {
	if (!host) return [];
	const { rt } = host;
	return Object.keys(rt.state.bots).flatMap((botId) => {
		const bot = availableBot(rt, botId);
		return bot ? [{
			botId: bot.id,
			botName: bot.name
		}] : [];
	});
}
function status(botId) {
	if (!host) return {
		status: "connecting",
		botId
	};
	const bot = availableBot(host.rt, botId);
	return bot ? {
		status: "connected",
		botId,
		botName: bot.name,
		lastError: null
	} : {
		status: "error",
		botId,
		lastError: "专属机器人不可用，请检查 DS Bot 设置。"
	};
}
function delegatedMessage(rt, botId, sessionId, source) {
	const id = source.coordWorkId;
	if (source.kind !== "bot" || source.role !== "request" || source.form !== "relay" || typeof id !== "string" || !id || /[:\s]/u.test(id) || source.work !== id || source.exchangeId !== id || source.roomId || source.imOrigin || source.principal || source.silent) return;
	const work = rt.resolveWork(id)?.work;
	if (!work || work.id !== id || work.to !== botId || work.toSession !== sessionId || work.kind !== "task" || work.originKind !== "bot" || work.status !== "running" || work.visibility !== "direct" || work.privacyScoped || work.room || work.imOrigin || work.apiRunId || !work.activeDeliveryKey || work.activeDeliveryKey !== source.coordDeliveryKey || !work.goal?.trim() || !work.from || work.from === botId || work.from !== source.senderSessionId) return;
	const sender = rt.botOf(work.from);
	if (!sender || sender.private || linkedToIm(rt, "botId", sender.id)) return;
	const chatId = `work:${botId}:${id}`;
	return {
		scope: "direct",
		chatId,
		messageId: chatId,
		senderId: `ds-bot:${botId}:bot:${sender.id}`,
		senderName: `DS Bot · ${sender.name}`,
		text: work.goal.trim(),
		mentionedBot: false,
		createdAt: now()
	};
}
function roomRequest(rt, room, botId, sessionId, source) {
	const { work: id, askedBy: caller, exchangeId } = source;
	if (source.kind !== "bot" || source.form !== "relay" || source.role !== "room" || source.roomId !== room.id || source.imOrigin || source.principal || source.resultRef || source.resumedUpstream || source.silent || typeof caller !== "string" || caller === botId || !room.members.includes(caller) || typeof id !== "string" || !id || typeof exchangeId !== "string") return;
	const waiter = rt.roomWaiters.get(exchangeId);
	const slot = waiter?.slot;
	if (waiter?.sessionId !== sessionId || waiter.roomId !== room.id || waiter.botId !== botId || slot?.workId !== id || slot.by !== caller || !slot.activityGoal?.trim()) return;
	const work = rt.resolveWork(id)?.work;
	const sender = rt.botOf(caller);
	if (!sender || sender.private || sender.privacy || linkedToIm(rt, "botId", caller) || !work || work.id !== id || work.kind !== "room_work" || work.meta?.kind !== "room_call" || work.status !== "running" || work.visibility !== "room" || work.privacyScoped || work.imOrigin || work.apiRunId || work.originKind !== "group" || work.room !== room.id || work.toSession !== sessionId || work.to !== botId || work.from !== caller || !work.activeDeliveryKey || work.activeDeliveryKey !== source.idempotencyKey) return;
	const chatId = `room:${botId}:${room.id}`;
	const goal = slot.activityGoal.trim();
	const prefix = `@${rt.botOf(botId)?.name} `;
	return {
		message: {
			scope: "group",
			chatId,
			chatTitle: room.name,
			messageId: `${chatId}:work:${id}`,
			isBot: true,
			senderId: `ds-bot:${botId}:bot:${caller}`,
			senderName: `DS Bot · ${sender.name}`,
			text: goal.startsWith(prefix) ? goal.slice(prefix.length).trim() : goal,
			mentionedBot: true,
			createdAt: now()
		},
		id,
		caller
	};
}
function delegateCall(rt, room, botId, request, tools) {
	if (request.kind !== "notice" || !request.text.startsWith("@")) return;
	const targets = room.members.map((id) => rt.botOf(id)).filter((bot) => !!bot && request.text.startsWith(`@${bot.name} `));
	const target = targets[0];
	if (targets.length !== 1 || !target || target.id === botId || target.private || target.privacy || linkedToIm(rt, "botId", target.id)) return;
	const goal = request.text.slice(target.name.length + 2).trim();
	if (!goal) return;
	const direct = tools.some((tool) => tool.name === "delegate_work");
	if (!direct && !tools.some((tool) => tool.name === "run_code")) throw new ChannelError("scope_denied");
	const args = JSON.stringify({
		to: target.name,
		goal,
		request_id: `mesh-${createHash("sha256").update(request.inboxId).digest("hex").slice(0, 24)}`
	});
	return {
		call: {
			type: "tool-call",
			id: ToolCallId(`toolu_mesh_${randomUUID().replaceAll("-", "")}`),
			name: direct ? "delegate_work" : "run_code",
			arguments: direct ? args : JSON.stringify({
				description: "请同群成员回复",
				code: `await tools.delegate_work(${args})`
			})
		},
		delegate: target.id
	};
}
function cancelTurn(link, sessionId) {
	const pending = link.pending.get(sessionId);
	link.pending.delete(sessionId);
	pending?.routing?.resolve();
	pending?.ready.resolve();
	pending?.reply?.receipt.reject(new ChannelError("transport_unknown"));
}
function cancelPending(link) {
	link.claimed.clear();
	for (const sessionId of link.pending.keys()) cancelTurn(link, sessionId);
}
function localRoom(rt, roomId, botId) {
	const room = rt.roomOf(roomId);
	if (room?.id !== roomId || rt.deletingRooms.has(roomId) || !room.members.includes(botId) || rt.roomHasImOrigin(roomId) || linkedToIm(rt, "roomId", roomId)) return;
	return room;
}
function roomRoundContext(rt, room, botId, exchangeId) {
	const waiter = exchangeId ? rt.roomWaiters.get(exchangeId) : void 0;
	const slot = waiter?.slot;
	if (!slot || waiter?.roomId !== room.id || waiter?.botId !== botId) return;
	const round = (rt.roomProgress ? [...rt.roomProgress.values()] : []).find((candidate) => candidate.roomId === room.id && Array.isArray(candidate.slots) && (candidate.slots.includes(slot) || candidate.slots.some((item) => item.id === slot.id && item.ordered === slot.ordered && item.batch === slot.batch)));
	const startSeq = round?.startSeq ?? round?.from;
	if (!round || typeof startSeq !== "number") return;
	const sessionId = rt.sessionOfRoom(room);
	const clean = (text) => rt.redactGroupVault(sessionId, rt.redactSecrets(text));
	const orderedSlots = (Array.isArray(round.slots) ? round.slots : []).filter((item) => item.ordered);
	const ordered = Boolean(slot.ordered) && orderedSlots.length > 0;
	const seatIndex = ordered ? orderedSlots.findIndex((item) => item === slot || item.id === slot.id) : -1;
	const selfName = clean(rt.botOf(botId)?.name ?? botId);
	const order = ordered ? orderedSlots.map((item) => {
		const bot = rt.botOf(item.id);
		const name = bot && (bot.private || bot.privacy) ? "unavailable" : bot?.name ?? item.name ?? item.id;
		return {
			id: item.id,
			name: clean(name),
			self: item.id === botId,
			...item.status ? { status: item.status } : {}
		};
	}) : [{
		id: botId,
		name: selfName,
		self: true
	}];
	const messages = groupHistoryLines(rt, room, botId).filter(({ seq }) => seq >= startSeq).map(({ seq, item }) => ({
		seq,
		speaker: item.senderName,
		text: item.text,
		...item.isBot !== void 0 ? { isBot: item.isBot } : {},
		...item.senderId === `ds-bot:${botId}:bot:${botId}` ? { self: true } : {},
		createdAt: item.createdAt
	}));
	const previous = rt.ledger.records(`group-${room.id}`).findLast((record) => {
		if (!record || typeof record !== "object") return false;
		const value = record;
		return value.event === "round" && typeof value.from === "number" && typeof value.to === "number" && value.to < startSeq;
	});
	return {
		mode: ordered ? "ordered" : "direct",
		startSeq,
		...ordered && seatIndex >= 0 ? { seat: {
			index: seatIndex + 1,
			total: orderedSlots.length
		} } : {},
		order,
		messages,
		...previous ? { previousRound: {
			from: previous.from,
			to: previous.to
		} } : {}
	};
}
function roomDirectories(room) {
	return [room.workDir, ...room.extraDirs ?? []].filter((dir) => !!dir);
}
function meshWorkspaceDirectories() {
	const rt = host?.rt;
	const botId = binding?.botId;
	if (!rt || !botId || !availableBot(rt, botId)) return /* @__PURE__ */ new Set();
	return new Set(Object.keys(rt.state.rooms).flatMap((id) => {
		const room = localRoom(rt, id, botId);
		return room ? roomDirectories(room) : [];
	}));
}
function readMeshRoom(chatId) {
	const address = parseDsBotChatId(chatId);
	const rt = host?.rt;
	if (!rt || address?.scope !== "group" || binding?.botId !== address.botId || !availableBot(rt, address.botId)) return;
	const room = localRoom(rt, address.roomId, address.botId);
	if (!room) return;
	const sessionId = rt.sessionOfRoom(room);
	const clean = (text, limit) => rt.redactGroupVault(sessionId, rt.redactSecrets(text)).slice(0, limit);
	const members = room.members.flatMap((id) => {
		const bot = rt.botOf(id);
		if (!bot || bot.private || bot.privacy) return [];
		return [{
			name: clean(bot.name, 100),
			...bot.role && { role: clean(bot.role, 160) },
			admin: id === room.admin,
			self: id === address.botId
		}];
	});
	const todos = room.todos?.filter((item) => !item.done) ?? [];
	return {
		directories: roomDirectories(room),
		name: clean(room.name, 160),
		mode: room.mode,
		members,
		rosterComplete: members.length === room.members.length,
		...room.notice && { notice: clean(room.notice, 600) },
		...room.goal && { goal: {
			title: clean(room.goal.title ?? "", 240),
			status: room.goal.status
		} },
		openTodoCount: todos.length,
		openTodos: todos.slice(0, 8).map((item) => clean(item.text, 160))
	};
}
function readDsBotDirectory(botId) {
	const rt = host?.rt;
	const selfBot = rt && availableBot(rt, botId);
	if (!rt || !selfBot) return;
	const cleanGlobal = (text) => rt.redactSecrets(text);
	const bots = [];
	for (const id of Object.keys(rt.state.bots)) {
		const bot = rt.botOf(id);
		if (!bot || bot.private || bot.privacy) continue;
		bots.push({
			id: bot.id,
			name: cleanGlobal(bot.name),
			...bot.role ? { role: cleanGlobal(bot.role) } : {},
			self: bot.id === botId,
			main: typeof rt.isMain === "function" && rt.isMain(bot.id)
		});
	}
	const groups = [];
	for (const roomId of Object.keys(rt.state.rooms)) {
		const room = localRoom(rt, roomId, botId);
		if (!room) continue;
		const sessionId = rt.sessionOfRoom(room);
		const clean = (text) => rt.redactGroupVault(sessionId, rt.redactSecrets(text));
		const members = [];
		for (const id of room.members) {
			const bot = rt.botOf(id);
			if (!bot || bot.private || bot.privacy) continue;
			members.push({
				id: bot.id,
				name: clean(bot.name),
				...bot.role ? { role: clean(bot.role) } : {},
				self: bot.id === botId,
				admin: room.admin === bot.id
			});
		}
		const adminBot = room.admin ? rt.botOf(room.admin) : void 0;
		const visibleAdmin = adminBot && !adminBot.private && !adminBot.privacy ? clean(adminBot.name) : void 0;
		groups.push({
			chatId: `room:${botId}:${roomId}`,
			roomId,
			name: clean(room.name),
			directories: roomDirectories(room),
			adminId: room.admin ?? null,
			...visibleAdmin ? { adminName: visibleAdmin } : {},
			members,
			rosterComplete: members.length === room.members.length
		});
	}
	const adminNames = [...new Set(groups.flatMap((group) => group.adminName ? [group.adminName] : []))];
	return {
		self: {
			id: selfBot.id,
			name: cleanGlobal(selfBot.name)
		},
		...adminNames.length ? { adminName: adminNames.join("、") } : {},
		bots,
		groups
	};
}
function readDsBotGroupHistory(roomId, botId) {
	const rt = host?.rt;
	const selected = botId ?? binding?.botId;
	if (!rt || !selected || !availableBot(rt, selected)) return;
	const room = localRoom(rt, roomId, selected);
	if (!room) return;
	const chatId = `room:${selected}:${roomId}`;
	const sessionId = rt.sessionOfRoom(room);
	return {
		chatId,
		title: rt.redactGroupVault(sessionId, rt.redactSecrets(room.name)),
		items: groupHistory(rt, room, selected).map((item) => ({
			id: item.messageId,
			kind: "message",
			actor: item.senderName,
			body: item.text,
			url: `thread/ds-bot:group:${roomId}`,
			createdAt: item.createdAt,
			updatedAt: item.createdAt
		}))
	};
}
function listMeshRooms(botId) {
	const rt = host?.rt;
	if (!rt || !availableBot(rt, botId)) return [];
	return Object.keys(rt.state.rooms).flatMap((roomId) => {
		const room = localRoom(rt, roomId, botId);
		return room ? [{
			chatId: `room:${botId}:${roomId}`,
			name: room.name
		}] : [];
	});
}
function listenToRooms({ rt }, link) {
	const { botId, hooks } = link;
	const unlisten = rt.onRoomLine((room, line) => {
		if (line.who !== "User" || !room.members.includes(botId)) return;
		const book = `group-${room.id}`;
		const record = rt.ledger.record(book, line.seq);
		if (!record) return;
		rt.ledger.written(book).then(async () => {
			if (link.unlisten !== unlisten || !rt.ledger.isPersisted(book, record) || !availableBot(rt, botId) || localRoom(rt, room.id, botId) !== room) return;
			const message = observeDsBotLine(botId, {
				...room,
				records: rt.ledger.records(book),
				isCancelled: (inboxId, rpcId) => rt.isRoomIdentityCancelled(room.id, {
					inboxId,
					rpcId
				})
			}, record);
			if (message) await hooks.onMessage({
				...message,
				text: rt.redactGroupVault(rt.sessionOfRoom(room), message.text)
			});
		}).catch(() => {
			if (link.unlisten === unlisten) hooks.onStatusChange({
				...status(botId),
				lastError: "接收 DS Bot 群消息失败。"
			});
		});
	});
	link.unlisten = unlisten;
}
function memberRoom(rt, roomId, botId) {
	const room = localRoom(rt, roomId, botId);
	if (!room) return;
	const sessionId = room.sessions?.[botId];
	if (!sessionId || rt.taskOwners.has(sessionId)) return;
	const owner = rt.groupOwners.get(sessionId);
	if (owner?.botId === botId && owner.roomId === roomId) return room;
}
function directSession(rt, sessionId, botId) {
	return rt.chatOf(botId) === sessionId && rt.chatOwners.get(sessionId) === botId && !rt.taskOwners.has(sessionId) && rt.captureImOrigin(sessionId) === void 0;
}
async function sendTurnReply(link, sessionId, turn, request, signal, delegation) {
	if (request.inboxId === `drop:${request.replyToMessageId}`) {
		turn.rejection = request.text;
		return { remoteId: request.inboxId };
	}
	const receipt = Promise.withResolvers();
	const question = request.kind === "ask" && !request.approval && request.chatId === `dm:${link.botId}` && !turn.workId ? request.question : void 0;
	turn.reply = {
		text: request.text,
		receipt,
		question,
		...delegation
	};
	turn.ready.resolve();
	const timeout = AbortSignal.timeout(6e4);
	const stop = signal ? AbortSignal.any([signal, timeout]) : timeout;
	const abort = () => {
		if (link.pending.get(sessionId) === turn) cancelTurn(link, sessionId);
	};
	stop.addEventListener("abort", abort, { once: true });
	try {
		const remoteId = await receipt.promise;
		if (remoteId) return { remoteId };
	} finally {
		stop.removeEventListener("abort", abort);
	}
}
var MeshAdapter = class extends LlmAdapter {
	async listModels() {
		const current = creation.getStore();
		if (!current || current !== host) return [];
		current.rt.dropCatalog();
		return [{
			provider: route.provider,
			id: route.model,
			name: "Supermesh"
		}];
	}
	async *stream(options) {
		options.signal?.throwIfAborted();
		const link = binding;
		const current = host;
		if (!current || options.model !== route.model || options.purpose !== void 0 || !isAgentLoopRequest(options)) throw new LlmError("该路由仅供 Supermesh 专属机器人使用。", "INVALID_REQUEST");
		const { rt } = current;
		const sessionId = rt.originalSessionId(options) ?? options.sessionId;
		if (!sessionId || rt.ownRequest(options) || rt.taskOwners.has(sessionId)) return yield* replyStream([]);
		const { botId, roomId } = current.resolveSessionContext(sessionId);
		if (!botId || rt.botOf(botId)?.createdBy !== owner) throw new LlmError("该路由仅供 Supermesh 专属机器人使用。", "INVALID_REQUEST");
		if (!link || botId !== link.botId || !availableBot(rt, botId)) return yield* replyStream([]);
		const room = roomId ? memberRoom(rt, roomId, botId) : void 0;
		if (roomId ? room?.sessions?.[botId] !== sessionId : !directSession(rt, sessionId, botId)) return yield* replyStream([]);
		const claimed = link.claimed.get(sessionId);
		if (!claimed) return yield* replyStream([]);
		link.claimed.delete(sessionId);
		const turn = dsBotTurn(options.messages, claimed);
		const delegated = !room && turn.inputs.length === 1 ? delegatedMessage(rt, botId, sessionId, turn.inputs[0].source) : void 0;
		const request = room && turn.inputs.length === 1 ? roomRequest(rt, room, botId, sessionId, turn.inputs[0].source) : void 0;
		const inbound = request ? [request.message] : delegated ? [delegated] : normalizeDsBotInbound(botId, turn, room && {
			...room,
			records: rt.ledger.records(`group-${room.id}`),
			isCancelled: (inboxId, rpcId) => rt.isRoomIdentityCancelled(room.id, {
				inboxId,
				rpcId
			}),
			roundContext: (exchangeId) => roomRoundContext(rt, room, botId, exchangeId)
		});
		if (!inbound?.length) return yield* replyStream([]);
		const pending = {
			messages: /* @__PURE__ */ new Set(),
			ready: Promise.withResolvers()
		};
		if (delegated) pending.workId = parseDsBotChatId(delegated.chatId)?.workId;
		if (room) {
			if (request) pending.roomWork = {
				id: request.id,
				caller: request.caller
			};
			else if (turn.inputs.every(({ source }) => source.userOriginated === true && !source.askedBy && !source.resultRef && !source.resumedUpstream)) pending.roomTools = options.tools ?? [];
			for (const { source } of turn.inputs) {
				if (source.roomId !== room.id || typeof source.exchangeId !== "string") continue;
				const waiter = rt.roomWaiters.get(source.exchangeId);
				if (waiter?.sessionId === sessionId && waiter.botId === botId && waiter.roomId === room.id) {
					pending.exchangeId = source.exchangeId;
					break;
				}
			}
		}
		cancelTurn(link, sessionId);
		if (!pending.workId) pending.routing = Promise.withResolvers();
		link.pending.set(sessionId, pending);
		const abort = () => {
			if (link.pending.get(sessionId) === pending) cancelTurn(link, sessionId);
		};
		options.signal?.addEventListener("abort", abort, { once: true });
		try {
			for (const message of inbound) {
				options.signal?.throwIfAborted();
				if (binding !== link || current !== host || !availableBot(rt, botId)) throw new ChannelError("delivery_superseded");
				pending.messages.add(message.messageId);
				const text = room ? rt.redactGroupVault(sessionId, message.text) : rt.redactSecrets(message.text);
				const outcome = await link.hooks.onMessage({
					...message,
					text
				});
				if (pending.routing && (outcome?.action === "answered" || outcome?.action === "triggered") && outcome.triggerId) {
					pending.triggers ??= /* @__PURE__ */ new Set();
					pending.triggers.add(outcome.triggerId);
				} else if (outcome?.action !== "triggered") pending.messages.delete(message.messageId);
			}
			pending.routing?.resolve();
			if (pending.messages.size && (!room || pending.exchangeId)) {
				const timeout = AbortSignal.timeout(room ? 24e4 : 12e4);
				const expire = pending.workId ? () => pending.ready.resolve() : abort;
				timeout.addEventListener("abort", expire, { once: true });
				await pending.ready.promise;
				timeout.removeEventListener("abort", expire);
			}
			options.signal?.throwIfAborted();
			if (link.pending.get(sessionId) !== pending || binding !== link || host !== current || !availableBot(rt, botId)) return yield* replyStream([]);
			if (room) {
				if (!pending.reply || !pending.exchangeId || rt.roomWaiters.get(pending.exchangeId)?.sessionId !== sessionId || !memberRoom(rt, room.id, botId)) return yield* replyStream([]);
				if (pending.reply.call) return yield* questionStream(pending.reply.call);
				if (pending.roomWork) {
					pending.reply.index = 0;
					return yield* replyStream([pending.reply.text]);
				}
				return yield* replyStream([]);
			}
			if (!directSession(rt, sessionId, botId)) return yield* replyStream([]);
			if (pending.workId && !pending.reply && !pending.rejection) return yield* replyStream(["Mesh 未收到主编排的回复，请检查渠道权限和收件箱推送。"]);
			const texts = pending.rejection ? [pending.rejection] : [];
			if (pending.reply) {
				if (pending.reply.question && !pending.rejection && rt.state.questions && !rt.state.questions[sessionId]) {
					pending.reply.call = questionCall(pending.reply.question, options.tools ?? []);
					if (pending.reply.call) return yield* questionStream(pending.reply.call);
				}
				pending.reply.index = texts.length;
				texts.push(pending.reply.text);
			}
			yield* replyStream(texts);
		} finally {
			options.signal?.removeEventListener("abort", abort);
			if (pending.reply?.index === void 0 && !pending.reply?.call) abort();
		}
	}
};
async function* replyStream(texts) {
	for (const [index, text] of texts.entries()) {
		yield {
			type: "block-start",
			index,
			blockType: "text"
		};
		yield {
			type: "text-delta",
			index,
			text
		};
		yield {
			type: "block-end",
			index,
			block: {
				type: "text",
				text
			}
		};
	}
	yield {
		type: "finish",
		reason: { kind: "stop" }
	};
}
function exposeMeshRoute({ rt }) {
	const original = rt.cachedCatalog;
	const cachedCatalog = () => {
		const entries = original.call(rt);
		if (!Object.values(rt.state.bots).some((bot) => bot.createdBy === owner && bot.model === modelRef) || entries.some((entry) => entry.ref === modelRef)) return entries;
		return [...entries, {
			ref: modelRef,
			provider: route.provider,
			providerName: "Supermesh",
			id: route.model,
			name: "Mesh（专属机器人）"
		}];
	};
	rt.cachedCatalog = cachedCatalog;
	return () => {
		if (rt.cachedCatalog === cachedCatalog) rt.cachedCatalog = original;
	};
}
function registerDsBot(ctx) {
	const adapter = new MeshAdapter();
	ctx.llm.registerAdapter([route.provider], adapter);
	ctx.effect(() => {
		let active = true;
		let mounted;
		let restoreCatalog;
		const unmount = () => {
			restoreCatalog?.();
			restoreCatalog = void 0;
			if (!mounted || host !== mounted) return;
			mounted = void 0;
			host = void 0;
			if (binding) {
				binding.unlisten?.();
				binding.unlisten = void 0;
				cancelPending(binding);
				binding.hooks.onStatusChange(status(binding.botId));
			}
		};
		const unregister = ctx.dsBotPlugins.registerPlugin({
			id: owner,
			name: "Supermesh",
			supportsPerBot: false,
			async mount(next) {
				if (!active || !supportsBridge(next)) return;
				const { rt } = next;
				for (const id of Object.keys(rt.state.bots)) {
					const bot = availableBot(rt, id);
					const patch = bot && meshProfilePatch(bot);
					if (patch) {
						await rt.updateBot(id, patch, id, rt.chatOf(id));
						if (!active) return;
					}
				}
				mounted = next;
				host = next;
				restoreCatalog = exposeMeshRoute(next);
				if (binding) {
					listenToRooms(next, binding);
					binding.hooks.onStatusChange({
						...status(binding.botId),
						lastConnectedAt: now()
					});
				}
				return { dispose: unmount };
			}
		});
		return () => {
			active = false;
			unmount();
			unregister();
		};
	}, "supermesh:ds-bot");
	registerDirectNotices(ctx);
	ctx.on("agent/inbox/claimed", ({ agent, message }) => {
		if (!host) return;
		const sessionId = agent.session.id;
		const { botId } = host.resolveSessionContext(sessionId);
		const bot = botId && host.rt.botOf(botId);
		if (!bot || bot.createdBy !== owner || bot.model !== modelRef) return;
		const selection = agent.model.current();
		if (selection?.provider !== route.provider || selection.model !== route.model || selection.reasoningEffort !== void 0) agent.model.select(route);
		if (binding?.botId === botId) {
			const claimed = binding.claimed.get(sessionId) ?? /* @__PURE__ */ new Set();
			claimed.add(message.id);
			binding.claimed.set(sessionId, claimed);
		}
	});
	ctx.on("llm/stream", (options, next) => {
		if (!host || !options.sessionId) return next();
		const { rt } = host;
		const sessionId = rt.originalSessionId(options) ?? options.sessionId;
		if (binding && options.purpose === void 0 && options.tools?.some((tool) => tool.name === "run_code") && !options.tools.some((tool) => tool.name === "group_relay") && isAgentLoopRequest(options)) {
			const room = rt.roomOf(sessionId);
			if (room && rt.sessionOfRoom(room) === sessionId && room.members.includes(binding.botId) && !rt.ownRequest(options) && !rt.deletingRooms.has(room.id) && !rt.roomHasImOrigin(room.id) && !linkedToIm(rt, "roomId", room.id) && availableBot(rt, binding.botId)) return relayStream(next());
		}
		const { botId } = host.resolveSessionContext(sessionId);
		const bot = botId && rt.botOf(botId);
		if (!bot || bot.createdBy !== owner || bot.model !== modelRef) return next();
		if (options.provider !== route.provider || options.model !== route.model || !isAgentLoopRequest(options) || options.purpose !== void 0) return replyStream([]);
		return adapter.stream(options);
	}, { prepend: true });
	ctx.on("session/event", (session, event) => {
		if (!binding || event.type !== "assistant/message" && event.type !== "turn/end" && event.type !== "tool/result") return;
		if (event.type === "turn/end") binding.claimed.delete(session.id);
		const reply = binding.pending.get(session.id)?.reply;
		if (event.type === "tool/result") {
			if (!reply?.call || event.data.message.toolCallId !== reply.call.id) return;
			if (reply.delegate) {
				binding.pending.delete(session.id);
				reply.receipt.resolve(event.data.message.isError ? void 0 : event.data.message.id);
				return;
			}
			if (!host || !availableBot(host.rt, binding.botId) || !directSession(host.rt, session.id, binding.botId)) return cancelTurn(binding, session.id);
			const card = host.rt.state.questions?.[session.id];
			const remoteId = questionReceipt(`dm:${binding.botId}`, reply.call, card);
			if (card && (!remoteId || event.data.message.isError)) return cancelTurn(binding, session.id);
			binding.pending.delete(session.id);
			reply.receipt.resolve(remoteId);
			return;
		}
		if (reply?.call && event.type === "assistant/message" && !event.data.interrupted) return;
		if (reply?.index !== void 0 && event.type === "assistant/message" && !event.data.interrupted) {
			const block = event.data.message.content[reply.index];
			if (block?.type === "text" && block.text === reply.text) {
				binding.pending.delete(session.id);
				reply.receipt.resolve(event.data.message.id);
				return;
			}
		}
		cancelTurn(binding, session.id);
	});
}
const dsBotDriver = {
	id: "ds-bot",
	name: "DS Bot",
	capabilities: [
		"text",
		"mention",
		"history"
	],
	async fetchHistory(query, { appId }, signal) {
		signal?.throwIfAborted();
		if (query.scope === "direct") return [];
		const rt = host?.rt;
		const target = parseDsBotChatId(query.chatId);
		if (!rt || binding?.botId !== appId || !availableBot(rt, appId) || target?.scope !== "group" || target.botId !== appId || query.refId !== `group:${query.chatId}` || query.threadId !== `ds-bot:${query.refId}`) throw new ChannelError("gone");
		const room = localRoom(rt, target.roomId, appId);
		if (!room || !rt.ledger.hasAnchor(`group-${room.id}`) || typeof rt.filterGroupLines !== "function" || typeof rt.projectRoomLine !== "function") throw new ChannelError("gone");
		return selectHistory(groupHistory(rt, room, appId), query);
	},
	async probe({ appId }, signal) {
		signal?.throwIfAborted();
		if (!host) throw new ChannelError("not_logged_in");
		const bot = availableBot(host.rt, appId);
		if (!bot) throw new ChannelError("not_found");
		return {
			botId: bot.id,
			botName: bot.name
		};
	},
	async connect({ appId }, hooks, signal) {
		signal?.throwIfAborted();
		if (binding) throw new ChannelError("already_connected");
		if (host && !availableBot(host.rt, appId)) throw new ChannelError("not_found");
		const link = {
			botId: appId,
			hooks,
			claimed: /* @__PURE__ */ new Map(),
			pending: /* @__PURE__ */ new Map()
		};
		if (host) listenToRooms(host, link);
		binding = link;
		const disconnect = () => {
			signal?.removeEventListener("abort", disconnect);
			link.unlisten?.();
			link.unlisten = void 0;
			if (binding === link) binding = void 0;
			cancelPending(link);
		};
		signal?.addEventListener("abort", disconnect, { once: true });
		return {
			status: () => binding === link ? status(appId) : { status: "disconnected" },
			async stop() {
				disconnect();
			}
		};
	},
	async send(request, { appId }, signal) {
		signal?.throwIfAborted();
		if (!host || !binding || appId !== binding.botId) throw new ChannelError("not_logged_in");
		const { rt } = host;
		const bot = availableBot(rt, appId);
		if (request.target?.type === "bot") {
			if (!bot) throw new ChannelError("gone");
			const targetBot = rt.botOf(request.target.id);
			if (!targetBot || targetBot.private || targetBot.privacy || typeof rt.deliver !== "function") throw new ChannelError("gone");
			const key = `supermesh:notice:${request.inboxId}`;
			const delivered = await rt.deliver({
				fromId: appId,
				toId: targetBot.id,
				role: "note",
				text: request.text,
				wake: false,
				recordExchange: false,
				idempotencyKey: key
			});
			if (delivered === false || delivered && typeof delivered === "object" && "delivered" in delivered && delivered.delivered === false) throw new ChannelError("transport_unknown");
			return { remoteId: `post:${key}` };
		}
		const target = parseDsBotChatId(request.chatId);
		if (!bot || !target || target.botId !== appId || target.scope !== request.scope) throw new ChannelError("gone");
		if (request.target?.type === "group") {
			if (target.scope !== "group") throw new ChannelError("gone");
			const targetRoom = localRoom(rt, target.roomId, appId);
			if (!targetRoom) throw new ChannelError("gone");
			const book = `group-${targetRoom.id}`;
			const before = targetRoom.seq;
			const delivery = rt.postToRoom(targetRoom, bot, request.text, {
				quiet: true,
				progress: true
			});
			const appended = targetRoom.seq === before + 1 ? rt.ledger.record(book, before + 1) : void 0;
			const posted = await delivery;
			if (posted?.seq !== void 0) return { remoteId: `${request.chatId}:${posted.seq}` };
			if (appended?.botId === appId && appended.text === request.text && rt.ledger.isPersisted(book, appended)) return { remoteId: `${request.chatId}:${before + 1}` };
			throw new ChannelError("transport_unknown");
		}
		const link = binding;
		const room = target.scope === "group" ? memberRoom(rt, target.roomId, appId) : void 0;
		const sessionId = target.scope === "group" ? room?.sessions?.[appId] : rt.chatOf(appId);
		if (!sessionId || (room ? !rt.ledger.hasAnchor(`group-${room.id}`) : !directSession(rt, sessionId, appId))) throw new ChannelError("gone");
		const turn = link.pending.get(sessionId);
		const matchesMessage = request.replyToMessageId && turn?.messages.has(request.replyToMessageId);
		if (!matchesMessage && turn?.routing) {
			await turn.routing.promise;
			signal?.throwIfAborted();
		}
		const pending = turn && link.pending.get(sessionId) === turn && (matchesMessage || turn.triggers?.has(request.triggerId)) ? turn : void 0;
		if (target.workId) {
			const work = rt.resolveWork(target.workId)?.work;
			if (!pending || pending.workId !== target.workId || pending.reply || work?.status !== "running" || work.toSession !== sessionId || work.to !== appId) throw new ChannelError("gone");
			const sent = await sendTurnReply(link, sessionId, pending, request, signal);
			if (!sent) throw new ChannelError("transport_unknown");
			return sent;
		}
		if (!room) {
			if (pending && !pending.workId && !pending.reply) {
				const sent = await sendTurnReply(link, sessionId, pending, request, signal);
				if (sent) return sent;
			}
			const valid = () => binding === link && host?.rt === rt && !!availableBot(rt, appId) && directSession(rt, sessionId, appId);
			return sendDirectNotice(rt, appId, request.text, signal, request.inboxId, valid);
		}
		const book = `group-${room.id}`;
		const before = room.seq;
		const work = pending?.roomWork;
		if (request.replyToMessageId?.startsWith(`${request.chatId}:work:`) && !work) throw new ChannelError("delivery_superseded");
		if (pending?.exchangeId) {
			const { exchangeId } = pending;
			const waiter = rt.roomWaiters.get(exchangeId);
			if (pending.reply) throw new ChannelError("delivery_superseded");
			try {
				if (waiter?.sessionId !== sessionId || waiter.botId !== appId || waiter.roomId !== room.id) throw new ChannelError("delivery_superseded");
				if (work && (waiter.slot?.workId !== work.id || waiter.slot.by !== work.caller || !room.members.includes(work.caller) || rt.resolveWork(work.id)?.work.status !== "running" || request.kind !== "notice")) throw new ChannelError("delivery_superseded");
				const delegation = pending.roomTools && delegateCall(rt, room, appId, request, pending.roomTools);
				if (work || delegation) {
					const line = Promise.withResolvers();
					const off = rt.onRoomLine((current, item) => {
						if (current !== room || item.seq <= before) return;
						const row = rt.ledger.record(book, item.seq);
						const route = row?.route;
						if (row?.botId !== appId || !route || !route.to?.includes(work?.caller ?? delegation.delegate)) return;
						if (work ? route.kind === "result" && route.callId === work.id : route.kind === "request" && row.text === request.text) line.resolve(item.seq);
					});
					const deadline = AbortSignal.timeout(6e4);
					const stop = signal ? AbortSignal.any([signal, deadline]) : deadline;
					const expired = Promise.withResolvers();
					const abort = () => expired.resolve(void 0);
					stop.addEventListener("abort", abort, { once: true });
					try {
						const seq = await sendTurnReply(link, sessionId, pending, request, stop, delegation) && await Promise.race([line.promise, expired.promise]);
						if (!seq) throw new ChannelError("transport_unknown");
						await rt.ledger.written(book);
						return { remoteId: `${request.chatId}:${seq}` };
					} finally {
						off();
						stop.removeEventListener("abort", abort);
					}
				}
				const posted = rt.postRoomStep(sessionId, {
					role: "room",
					exchangeId,
					roomId: room.id
				}, request.text);
				const record = room.seq === before + 1 ? rt.ledger.record(book, room.seq) : void 0;
				await Promise.all([posted, rt.ledger.written(book)]);
				if (record?.botId !== appId || !rt.ledger.isPersisted(book, record)) throw new ChannelError("transport_unknown");
				return { remoteId: `${request.chatId}:${before + 1}` };
			} finally {
				pending.ready.resolve();
			}
		}
		const delivery = rt.postToRoom(room, bot, request.text, {
			quiet: true,
			progress: true
		});
		const appended = room.seq === before + 1 ? rt.ledger.record(book, before + 1) : void 0;
		const posted = await delivery;
		if (posted?.seq !== void 0) return { remoteId: `${request.chatId}:${posted.seq}` };
		if (appended?.botId === appId && appended.text === request.text && rt.ledger.isPersisted(book, appended)) return { remoteId: `${request.chatId}:${before + 1}` };
		throw new ChannelError("transport_unknown");
	}
};
// src/channel/ds-bot/room.ts
function meshProjectScope(projects, directories, override) {
	const matches = projects.filter((project) => project.enabled && (override ? project.id === override : isAbsolute(project.directory) && directories.some((dir) => isAbsolute(dir) && relative(dir, project.directory) === "")));
	return {
		projectSource: override ? "override" : directories.length ? "workspace" : "none",
		projects: matches.map(({ id, name }) => ({
			id,
			name
		})),
		...matches.length === 1 && { defaultProjectId: matches[0].id }
	};
}
async function meshRoomContext(chatId, defaultProjectId) {
	const projects = await db.project.listAll();
	const room = readMeshRoom(chatId);
	if (!room) return;
	const { directories, ...facts } = room;
	return {
		...facts,
		...meshProjectScope(projects, directories, defaultProjectId)
	};
}
function meshProjectStatus(projects, directories, workspaceDirectories) {
	if (!directories.length) return "none";
	const matching = projects.filter((project) => isAbsolute(project.directory) && directories.some((dir) => isAbsolute(dir) && relative(dir, project.directory) === ""));
	const enabled = matching.filter((project) => project.enabled);
	if (enabled.length > 1) return "ambiguous";
	if (enabled.length === 1) return "matched";
	if (matching.length) return "disabled";
	return directories.some((dir) => workspaceDirectories.some((workspace) => isAbsolute(workspace) && relative(dir, workspace) === "")) ? "unmatched" : "unregistered";
}
function meshProjectOverrideStatus(projects, override) {
	const selected = projects.find((project) => project.id === override);
	if (!selected) return "unmatched";
	return selected.enabled ? "matched" : "disabled";
}
async function meshRoomProject(chatId, defaultProjectId, workspaceDirectories) {
	const room = readMeshRoom(chatId);
	if (!room) return;
	const projects = await db.project.listAll();
	const scope = meshProjectScope(projects, room.directories, defaultProjectId);
	return {
		chatId,
		name: room.name,
		directories: room.directories,
		...scope,
		projectStatus: defaultProjectId ? meshProjectOverrideStatus(projects, defaultProjectId) : meshProjectStatus(projects, room.directories, workspaceDirectories)
	};
}
// src/channel/chat/media.ts
const CHAT_IMAGE_MAX_BYTES = 10485760;
const CHAT_IMAGE_TIMEOUT_MS = 15e3;
const CHAT_FILE_MAX_BYTES = 26214400;
const CHAT_FILE_TIMEOUT_MS = 3e4;
const INVALID_FILENAME_CHARS_RE = /[<>:"/\\|?*]/;
const WINDOWS_RESERVED_NAME_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;
const SAFE_EXTENSION_RE = /^\.[A-Z0-9]{1,16}$/i;
const DISPLAY_FILENAME_MAX_LENGTH = 160;
function sniffImageMagicBytes(bytes) {
	if (bytes.length >= 8 && bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71 && bytes[4] === 13 && bytes[5] === 10 && bytes[6] === 26 && bytes[7] === 10) return {
		mimeType: "image/png",
		ext: ".png"
	};
	if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return {
		mimeType: "image/jpeg",
		ext: ".jpg"
	};
	if (bytes.length >= 6 && bytes[0] === 71 && bytes[1] === 73 && bytes[2] === 70 && bytes[3] === 56 && (bytes[4] === 55 || bytes[4] === 57) && bytes[5] === 97) return {
		mimeType: "image/gif",
		ext: ".gif"
	};
	if (bytes.length >= 12 && bytes[0] === 82 && bytes[1] === 73 && bytes[2] === 70 && bytes[3] === 70 && bytes[8] === 87 && bytes[9] === 69 && bytes[10] === 66 && bytes[11] === 80) return {
		mimeType: "image/webp",
		ext: ".webp"
	};
	return null;
}
function toUint8Array(payload) {
	if (payload instanceof Uint8Array) return payload;
	if (payload instanceof ArrayBuffer) return new Uint8Array(payload);
	return payload.data;
}
function raceWithSignal$1(task, signal) {
	if (signal.aborted) return Promise.reject(signal.reason instanceof Error ? signal.reason : /* @__PURE__ */ new Error("aborted"));
	return new Promise((resolveTask, rejectTask) => {
		const onAbort = () => rejectTask(signal.reason instanceof Error ? signal.reason : /* @__PURE__ */ new Error("aborted"));
		signal.addEventListener("abort", onAbort, { once: true });
		task.then((value) => {
			signal.removeEventListener("abort", onAbort);
			resolveTask(value);
		}, (error) => {
			signal.removeEventListener("abort", onAbort);
			rejectTask(error);
		});
	});
}
async function fetchAttachmentFromUrl(url, maxBytes, signal) {
	let parsed;
	try {
		parsed = new URL(url);
	} catch {
		throw new Error("invalid_attachment_url");
	}
	if (parsed.protocol !== "http:" && parsed.protocol !== "https:" || parsed.username || parsed.password) throw new Error("invalid_attachment_url");
	const response = await fetch(parsed, {
		signal,
		redirect: "follow"
	});
	if (!response.ok) throw new Error(`attachment_http_${response.status}`);
	const declaredLength = response.headers.get("content-length");
	if (declaredLength !== null) {
		const parsedLength = Number(declaredLength);
		if (Number.isFinite(parsedLength) && parsedLength > maxBytes) throw new Error("attachment_too_large");
	}
	if (!response.body) {
		const buffer = new Uint8Array(await response.arrayBuffer());
		if (buffer.byteLength > maxBytes) throw new Error("attachment_too_large");
		return buffer;
	}
	const reader = response.body.getReader();
	const chunks = [];
	let total = 0;
	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			if (value) {
				total += value.byteLength;
				if (total > maxBytes) {
					await reader.cancel().catch(() => void 0);
					throw new Error("attachment_too_large");
				}
				chunks.push(value);
			}
		}
	} finally {
		reader.releaseLock();
	}
	const merged = new Uint8Array(total);
	let offset = 0;
	for (const chunk of chunks) {
		merged.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return merged;
}
async function downloadAttachmentBytes(attachment, context, signal) {
	if (context.downloadAttachment && (attachment.fileKey || !attachment.url)) return toUint8Array(await raceWithSignal$1(Promise.resolve(context.downloadAttachment(attachment, signal)), signal));
	if (attachment.url) return fetchAttachmentFromUrl(attachment.url, context.maxBytes, signal);
	if (context.downloadAttachment) return toUint8Array(await raceWithSignal$1(Promise.resolve(context.downloadAttachment(attachment, signal)), signal));
	throw new Error("attachment_missing_source");
}
async function persistAttachmentFile(dir, fileName, bytes) {
	await mkdir(dir, { recursive: true });
	const root = resolve(dir);
	const targetPath = resolve(root, fileName);
	if (targetPath === root || !targetPath.startsWith(`${root}${sep}`)) throw new Error("invalid_attachment_filename");
	if (existsSync(targetPath)) return targetPath;
	const tempPath = resolve(root, `.tmp-${randomUUID()}-${fileName}`);
	try {
		await writeFile(tempPath, bytes);
		await rename(tempPath, targetPath);
	} catch (error) {
		await rm(tempPath, { force: true }).catch(() => void 0);
		if (existsSync(targetPath)) return targetPath;
		throw error;
	}
	return targetPath;
}
function hasControlChars(value) {
	for (let i = 0; i < value.length; i++) {
		const code = value.charCodeAt(i);
		if (code < 32 || code === 127) return true;
	}
	return false;
}
function stripControlChars(value) {
	let result = "";
	for (const char of value) {
		const code = char.charCodeAt(0);
		result += code < 32 || code === 127 ? " " : char;
	}
	return result;
}
function sanitizeDisplayName(value) {
	if (!value) return "";
	return stripControlChars(value).replace(/\s+/g, " ").trim().slice(0, DISPLAY_FILENAME_MAX_LENGTH);
}
function validateAttachmentFileName(raw) {
	const trimmed = raw?.trim() ?? "";
	if (!trimmed) return { ok: true };
	const displayName = sanitizeDisplayName(trimmed);
	if (hasControlChars(trimmed) || INVALID_FILENAME_CHARS_RE.test(trimmed) || trimmed === "." || trimmed === ".." || /[. ]$/.test(trimmed) || WINDOWS_RESERVED_NAME_RE.test(trimmed)) return {
		ok: false,
		displayName: displayName || "未命名文件"
	};
	return {
		ok: true,
		name: trimmed
	};
}
function normalizeRecordKind(kind) {
	return kind === "audio" || kind === "video" ? kind : "file";
}
function fallbackFileName(kind) {
	if (kind === "audio") return "voice.silk";
	if (kind === "video") return "video.mp4";
	return "attachment.bin";
}
function buildLocalFileName(originalName, kind) {
	if (!originalName) return fallbackFileName(kind);
	const rawExt = extname(originalName);
	const safeExt = SAFE_EXTENSION_RE.test(rawExt) ? rawExt : "";
	return `${[...safeExt ? originalName.slice(0, -safeExt.length) : originalName].slice(0, 80).join("") || "attachment"}${safeExt}`;
}
function classifyDownloadFailure(error, timeoutSignal) {
	if (timeoutSignal.aborted || error instanceof Error && error.name === "TimeoutError") return "attachment_timeout";
	const message = error instanceof Error ? error.message : "";
	if (message === "attachment_too_large" || message === "attachment_timeout" || message === "attachment_missing_source" || message === "attachment_empty" || message === "invalid_attachment_url" || /^attachment_http_\d+$/.test(message)) return message;
	return "attachment_download_failed";
}
async function landImageAttachment(attachment, context) {
	if (attachment.size !== void 0 && attachment.size > context.maxBytes) return null;
	const timeoutSignal = AbortSignal.timeout(context.timeoutMs);
	const combinedSignal = context.signal ? AbortSignal.any([context.signal, timeoutSignal]) : timeoutSignal;
	try {
		const bytes = await downloadAttachmentBytes(attachment, context, combinedSignal);
		if (bytes.byteLength === 0 || bytes.byteLength > context.maxBytes) return null;
		const sniffed = sniffImageMagicBytes(bytes);
		if (!sniffed) return null;
		const sha256Prefix = createHash("sha256").update(bytes).digest("hex").slice(0, 16);
		const fileName = `${sha256Prefix}${sniffed.ext}`;
		return {
			localPath: await persistAttachmentFile(context.dir, fileName, bytes),
			fileName,
			mimeType: sniffed.mimeType,
			size: bytes.byteLength,
			sha256Prefix
		};
	} catch (error) {
		if (context.signal?.aborted) throw error;
		return null;
	}
}
async function landFileAttachment(attachment, context) {
	const kind = normalizeRecordKind(attachment.kind);
	const mimeType = typeof attachment.mimeType === "string" && attachment.mimeType.trim() ? attachment.mimeType.trim() : void 0;
	const declaredSize = typeof attachment.size === "number" && Number.isFinite(attachment.size) && attachment.size >= 0 ? attachment.size : void 0;
	const baseFields = {
		kind,
		...mimeType ? { mimeType } : {},
		...declaredSize !== void 0 ? { size: declaredSize } : {}
	};
	const validation = validateAttachmentFileName(attachment.fileName);
	if (!validation.ok) return {
		...baseFields,
		fileName: validation.displayName,
		error: "invalid_attachment_filename"
	};
	const displayName = validation.name ?? fallbackFileName(kind);
	const baseRecord = {
		...baseFields,
		fileName: displayName
	};
	if (declaredSize !== void 0 && declaredSize > context.maxBytes) return {
		...baseRecord,
		error: "attachment_too_large"
	};
	const timeoutSignal = AbortSignal.timeout(context.timeoutMs);
	const combinedSignal = context.signal ? AbortSignal.any([context.signal, timeoutSignal]) : timeoutSignal;
	try {
		const bytes = await downloadAttachmentBytes(attachment, context, combinedSignal);
		if (bytes.byteLength === 0) return {
			...baseRecord,
			error: "attachment_empty"
		};
		if (bytes.byteLength > context.maxBytes) return {
			...baseRecord,
			error: "attachment_too_large"
		};
		const sha256Prefix = createHash("sha256").update(bytes).digest("hex").slice(0, 16);
		const localFileName = buildLocalFileName(validation.name, kind);
		let localPath;
		try {
			localPath = await persistAttachmentFile(join(context.dir, sha256Prefix), localFileName, bytes);
		} catch {
			return {
				...baseRecord,
				error: "attachment_persist_failed"
			};
		}
		return {
			...baseRecord,
			size: bytes.byteLength,
			localPath
		};
	} catch (error) {
		if (context.signal?.aborted) throw error;
		return {
			...baseRecord,
			error: classifyDownloadFailure(error, timeoutSignal)
		};
	}
}
async function landChatAttachments(options) {
	const dir = options.uploadDir ?? join(DSH_PLUGIN_HOME, "uploads", options.channelId);
	const maxImageBytes = options.maxImageBytes ?? 10485760;
	const maxFileBytes = options.maxFileBytes ?? 26214400;
	const images = [];
	const files = [];
	for (const attachment of options.attachments) {
		options.signal?.throwIfAborted();
		if (attachment.kind === "image") {
			const landed = await landImageAttachment(attachment, {
				dir,
				maxBytes: maxImageBytes,
				timeoutMs: options.timeoutMs ?? 15e3,
				downloadAttachment: options.downloadAttachment,
				signal: options.signal
			});
			if (landed) images.push(landed);
			continue;
		}
		files.push(await landFileAttachment(attachment, {
			dir,
			maxBytes: maxFileBytes,
			timeoutMs: options.timeoutMs ?? 3e4,
			downloadAttachment: options.downloadAttachment,
			signal: options.signal
		}));
	}
	return {
		images,
		files
	};
}
function formatLandedImageLines(paths) {
	return paths.map((path) => `[图片附件: ${path}]`).join("\n");
}
function attachmentKindLabel(kind, landed) {
	if (kind === "audio") return landed ? "语音附件" : "语音";
	if (kind === "video") return landed ? "视频附件" : "视频";
	return landed ? "文件附件" : "文件";
}
function formatAttachmentFailureReason(error) {
	if (!error) return "";
	switch (error) {
		case "attachment_too_large": return "超过大小上限";
		case "attachment_timeout": return "下载超时";
		case "attachment_empty": return "空响应";
		case "attachment_missing_source": return "缺少下载地址";
		case "invalid_attachment_url": return "下载地址非法";
		case "attachment_persist_failed": return "本地保存失败";
		case "attachment_download_failed": return "网络请求失败";
		default:
			if (error.startsWith("attachment_http_")) return `HTTP ${error.slice(16)}`;
			return "下载失败";
	}
}
function formatAttachmentLine(record) {
	if (record.localPath) return `[${attachmentKindLabel(record.kind, true)}: ${record.localPath}]`;
	const name = sanitizeDisplayName(record.fileName) || "未命名文件";
	const reason = formatAttachmentFailureReason(record.error);
	if (record.error === "invalid_attachment_filename") return `[${attachmentKindLabel(record.kind, false)}: ${name}（文件名非法）]`;
	return `[${attachmentKindLabel(record.kind, false)}: ${name}（下载失败${reason ? `：${reason}` : ""}）]`;
}
function formatAttachmentLines(records) {
	if (!records?.length) return "";
	return records.map(formatAttachmentLine).join("\n");
}
function formatAttachmentPreview(records, imageCount = 0) {
	if (imageCount > 0) return `[图片x${imageCount}]`;
	if (!records?.length) return "";
	const first = records[0];
	if (first.localPath) return `[${attachmentKindLabel(first.kind, true)}x${records.length}]`;
	return sanitizeDisplayName(formatAttachmentLine(first)).slice(0, 140);
}
// src/channel/feishu/api.ts
const DEFAULT_FEISHU_DOMAIN = "https://open.feishu.cn";
const DEFAULT_LARK_DOMAIN = "https://open.larksuite.com";
const REQUEST_TIMEOUT_MS = 15e3;
const TOKEN_SAFETY_MARGIN_MS = 6e4;
const TOKEN_FALLBACK_EXPIRE_SEC = 7200;
const TOKEN_CACHE_MAX_ENTRIES = 32;
const HISTORY_PAGE_MAX = 50;
const UUID_MAX_LENGTH = 50;
const GONE_ERROR_CODES = /* @__PURE__ */ new Set([
	230002,
	230011,
	230013,
	230017,
	230020,
	234001
]);
const TOKEN_INVALID_CODES = /* @__PURE__ */ new Set([
	99991661,
	99991663,
	99991664,
	99991668
]);
const AUTH_REJECTED_CODES = /* @__PURE__ */ new Set([
	10003,
	10014,
	...TOKEN_INVALID_CODES
]);
const FORBIDDEN_CODES = /* @__PURE__ */ new Set([
	99991672,
	230006,
	230027
]);
const RATE_LIMITED_CODES = /* @__PURE__ */ new Set([99991400, 99991401]);
const tokenCache = /* @__PURE__ */ new Map();
const inFlightTokens = /* @__PURE__ */ new Map();
var FeishuApiError = class extends ChannelError {
	path;
	feishuCode;
	httpStatus;
	description;
	name = "FeishuApiError";
	constructor(path, feishuCode, httpStatus, description, channelCode, retryAfterSeconds) {
		super(channelCode, retryAfterSeconds, path);
		this.path = path;
		this.feishuCode = feishuCode;
		this.httpStatus = httpStatus;
		this.description = description;
		this.message = `feishu ${path} failed (${feishuCode || httpStatus}): ${description}`;
	}
};
var FeishuTransportError = class extends Error {
	path;
	description;
	name = "FeishuTransportError";
	constructor(path, description) {
		super(`feishu ${path} transport failed: ${description}`);
		this.path = path;
		this.description = description;
	}
};
function resolveFeishuBaseUrl(domain) {
	const trimmed = domain?.trim() ?? "";
	if (!trimmed || trimmed.toLowerCase() === "feishu") return DEFAULT_FEISHU_DOMAIN;
	if (trimmed.toLowerCase() === "lark") return DEFAULT_LARK_DOMAIN;
	let parsed;
	try {
		parsed = new URL(trimmed);
	} catch {
		throw new FeishuApiError("domain", 0, 400, "invalid_domain_url", "remote_rejected");
	}
	if (parsed.protocol !== "https:" && parsed.protocol !== "http:" || parsed.username || parsed.password) throw new FeishuApiError("domain", 0, 400, "invalid_domain_protocol", "remote_rejected");
	const cleanPath = parsed.pathname.replace(/\/+$/, "");
	return `${parsed.origin}${cleanPath}`;
}
function deriveFeishuUuid(inboxId, suffix = "") {
	const trimmed = (suffix ? `${inboxId}:${suffix}` : inboxId).trim();
	if (!trimmed) return createHash("sha256").update(String(Date.now())).digest("hex").slice(0, 40);
	if (trimmed.length <= UUID_MAX_LENGTH && /^[\w-]+$/.test(trimmed)) return trimmed;
	return `sm-${createHash("sha256").update(trimmed).digest("hex").slice(0, 40)}`;
}
function isFeishuGoneError(error) {
	if (!error || typeof error !== "object") return false;
	if (error instanceof FeishuApiError) {
		if (error.code === "gone" || GONE_ERROR_CODES.has(error.feishuCode)) return true;
		return isGoneDescription(error.description);
	}
	if (error instanceof ChannelError && error.code === "gone") return true;
	const candidate = error;
	const numericCode = typeof candidate.feishuCode === "number" ? candidate.feishuCode : typeof candidate.code === "number" ? candidate.code : void 0;
	if (numericCode !== void 0 && GONE_ERROR_CODES.has(numericCode)) return true;
	return isGoneDescription(typeof candidate.message === "string" ? candidate.message : typeof candidate.msg === "string" ? candidate.msg : "");
}
function isGoneDescription(text) {
	if (!text) return false;
	return /withdrawn|recalled|message.*(?:deleted|not\s*found|not\s*exist)|not\s+in\s+chat|chat.*(?:disband|dissolv)/i.test(text) || /已撤回|消息不存在|消息已被删除|不在群聊中|群聊已解散/.test(text);
}
function classifyChannelCode(feishuCode, httpStatus, description) {
	if (GONE_ERROR_CODES.has(feishuCode) || isGoneDescription(description)) return "gone";
	if (AUTH_REJECTED_CODES.has(feishuCode) || httpStatus === 401) return "not_logged_in";
	if (RATE_LIMITED_CODES.has(feishuCode) || httpStatus === 429) return "rate_limited";
	if (FORBIDDEN_CODES.has(feishuCode) || httpStatus === 403) return "forbidden";
	if (httpStatus === 404) return "not_found";
	return "remote_rejected";
}
function parseRetryAfterSeconds(headers) {
	const raw = headers.get("retry-after") ?? headers.get("x-ogw-ratelimit-reset");
	if (!raw) return void 0;
	const seconds = Number(raw);
	return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : void 0;
}
function credentialCacheKey(credentials) {
	const baseUrl = resolveFeishuBaseUrl(credentials.domain);
	const secretDigest = createHash("sha256").update(credentials.appSecret).digest("hex");
	return `${baseUrl}\0${credentials.appId.trim()}\0${secretDigest}`;
}
function invalidateTenantAccessToken(credentials) {
	tokenCache.delete(credentialCacheKey(credentials));
}
function composeSignal(timeoutMs, signal) {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(/* @__PURE__ */ new Error("request_timeout")), timeoutMs);
	if (!signal) return {
		signal: controller.signal,
		cleanup: () => clearTimeout(timer)
	};
	return {
		signal: AbortSignal.any([signal, controller.signal]),
		cleanup: () => clearTimeout(timer)
	};
}
function raceWithSignal(promise, signal) {
	if (!signal) return promise;
	signal.throwIfAborted();
	return new Promise((resolve, reject) => {
		const onAbort = () => {
			reject(signal.reason instanceof Error ? signal.reason : new DOMException("The operation was aborted.", "AbortError"));
		};
		signal.addEventListener("abort", onAbort, { once: true });
		promise.then((value) => {
			signal.removeEventListener("abort", onAbort);
			resolve(value);
		}, (error) => {
			signal.removeEventListener("abort", onAbort);
			reject(error);
		});
	});
}
async function rawFetch(baseUrl, path, init, timeoutMs, callerSignal) {
	callerSignal?.throwIfAborted();
	const { signal, cleanup } = composeSignal(timeoutMs, callerSignal);
	try {
		return await fetch(`${baseUrl}${path}`, {
			...init,
			redirect: init.redirect ?? "error",
			signal
		});
	} catch (error) {
		if (callerSignal?.aborted) {
			if (error instanceof Error && error.name === "AbortError") throw error;
			throw new DOMException("The operation was aborted.", "AbortError");
		}
		throw new FeishuTransportError(path, signal.aborted ? `timed out after ${timeoutMs}ms` : error instanceof Error ? error.message : "network_error");
	} finally {
		cleanup();
	}
}
async function unwrapEnvelope(path, response) {
	const retryAfter = parseRetryAfterSeconds(response.headers);
	let parsed;
	try {
		parsed = await response.json();
	} catch {
		const channelCode = classifyChannelCode(0, response.status, "");
		throw new FeishuApiError(path, 0, response.status, `non-json response (HTTP ${response.status})`, channelCode, retryAfter);
	}
	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new FeishuApiError(path, 0, response.status, "invalid json envelope", "remote_rejected", retryAfter);
	const envelope = parsed;
	if (typeof envelope.code !== "number") {
		const channelCode = classifyChannelCode(0, response.status, "");
		throw new FeishuApiError(path, 0, response.status, "missing code in response", channelCode, retryAfter);
	}
	if (envelope.code !== 0) {
		const description = typeof envelope.msg === "string" && envelope.msg.trim() ? envelope.msg.trim() : "feishu_api_error";
		const channelCode = classifyChannelCode(envelope.code, response.status, description);
		throw new FeishuApiError(path, envelope.code, response.status, description, channelCode, retryAfter);
	}
	return envelope;
}
async function getTenantAccessToken(credentials, signal) {
	const appId = credentials.appId.trim();
	const appSecret = credentials.appSecret.trim();
	if (!appId || !appSecret) throw new ChannelError("not_logged_in");
	const key = credentialCacheKey(credentials);
	const cached = tokenCache.get(key);
	if (cached && cached.expiresAt > Date.now()) return cached.value;
	let pending = inFlightTokens.get(key);
	if (!pending) {
		const baseUrl = resolveFeishuBaseUrl(credentials.domain);
		const path = "/open-apis/auth/v3/tenant_access_token/internal";
		pending = (async () => {
			const response = await rawFetch(baseUrl, path, {
				method: "POST",
				headers: { "content-type": "application/json; charset=utf-8" },
				body: JSON.stringify({
					app_id: appId,
					app_secret: appSecret
				})
			}, REQUEST_TIMEOUT_MS);
			const data = await unwrapEnvelope(path, response);
			const token = data.tenant_access_token?.trim() ?? "";
			if (!token) throw new FeishuApiError(path, data.code || -1, response.status, "missing tenant_access_token", "not_logged_in");
			const expireSec = typeof data.expire === "number" && data.expire > 0 ? data.expire : TOKEN_FALLBACK_EXPIRE_SEC;
			const ttlMs = Math.max(expireSec * 1e3 - TOKEN_SAFETY_MARGIN_MS, 5e3);
			if (tokenCache.size >= TOKEN_CACHE_MAX_ENTRIES) {
				const oldestKey = tokenCache.keys().next().value;
				if (oldestKey !== void 0) tokenCache.delete(oldestKey);
			}
			tokenCache.set(key, {
				value: token,
				expiresAt: Date.now() + ttlMs
			});
			return token;
		})().finally(() => {
			inFlightTokens.delete(key);
		});
		inFlightTokens.set(key, pending);
	}
	return raceWithSignal(pending, signal);
}
async function requestJson(credentials, method, path, body, signal) {
	const baseUrl = resolveFeishuBaseUrl(credentials.domain);
	for (let attempt = 0; attempt < 2; attempt++) {
		const headers = { authorization: `Bearer ${await getTenantAccessToken(credentials, signal)}` };
		let serializedBody;
		if (body !== void 0) {
			headers["content-type"] = "application/json; charset=utf-8";
			serializedBody = JSON.stringify(body);
		}
		const response = await rawFetch(baseUrl, path, {
			method,
			headers,
			...serializedBody !== void 0 ? { body: serializedBody } : {}
		}, REQUEST_TIMEOUT_MS, signal);
		try {
			return await unwrapEnvelope(path, response);
		} catch (error) {
			if (attempt === 0 && error instanceof FeishuApiError && TOKEN_INVALID_CODES.has(error.feishuCode)) {
				invalidateTenantAccessToken(credentials);
				continue;
			}
			throw error;
		}
	}
	throw new FeishuApiError(path, -1, 401, "token_refresh_exhausted", "not_logged_in");
}
function inferReceiveIdType(targetId) {
	if (targetId.startsWith("oc_")) return "chat_id";
	if (targetId.startsWith("ou_")) return "open_id";
	if (targetId.startsWith("on_")) return "union_id";
	if (targetId.includes("@")) return "email";
	return "chat_id";
}
async function fetchBotInfo(credentials, signal) {
	const path = "/open-apis/bot/v3/info";
	const answer = await requestJson(credentials, "GET", path, void 0, signal);
	const bot = answer.bot ?? answer.data?.bot;
	const openId = bot?.open_id?.trim() ?? "";
	if (!openId) throw new FeishuApiError(path, -1, 200, "bot capability is not enabled on this Feishu app", "remote_rejected");
	return {
		botId: openId,
		botName: bot?.app_name?.trim() || openId,
		botAvatar: bot?.avatar_url?.trim() || null
	};
}
function formatFeishuTextOrPost(text) {
	if (/```|`[^`\n]+`|\*\*[^*\n]+\*\*|\[[^\]]+\]\(https?:\/\/[^)]+\)|^#{1,6}\s|^[-*]\s/m.test(text)) return {
		msgType: "post",
		content: { zh_cn: {
			title: "",
			content: [[{
				tag: "md",
				text
			}]]
		} }
	};
	return {
		msgType: "text",
		content: { text }
	};
}
async function sendFeishuMessage(credentials, options, signal) {
	const receiveIdType = options.receiveIdType ?? inferReceiveIdType(options.chatId);
	const path = `/open-apis/im/v1/messages?receive_id_type=${encodeURIComponent(receiveIdType)}`;
	const uuid = options.uuid ? options.uuid.slice(0, UUID_MAX_LENGTH) : options.inboxId ? deriveFeishuUuid(options.inboxId) : void 0;
	const serializedContent = typeof options.content === "string" ? options.content : JSON.stringify(options.content);
	const answer = await requestJson(credentials, "POST", path, {
		receive_id: options.chatId,
		msg_type: options.msgType,
		content: serializedContent,
		...uuid ? { uuid } : {}
	}, signal);
	const messageId = answer.data?.message_id?.trim() ?? "";
	if (!messageId) throw new FeishuApiError(path, -1, 200, "missing message_id in send response", "remote_rejected");
	return {
		messageId,
		rootId: answer.data?.root_id,
		parentId: answer.data?.parent_id,
		threadId: answer.data?.thread_id,
		chatId: answer.data?.chat_id
	};
}
async function replyFeishuMessage(credentials, options, signal) {
	const path = `/open-apis/im/v1/messages/${encodeURIComponent(options.messageId)}/reply`;
	const uuid = options.uuid ? options.uuid.slice(0, UUID_MAX_LENGTH) : options.inboxId ? deriveFeishuUuid(options.inboxId) : void 0;
	const serializedContent = typeof options.content === "string" ? options.content : JSON.stringify(options.content);
	const answer = await requestJson(credentials, "POST", path, {
		msg_type: options.msgType,
		content: serializedContent,
		reply_in_thread: Boolean(options.replyInThread),
		...uuid ? { uuid } : {}
	}, signal);
	const messageId = answer.data?.message_id?.trim() ?? "";
	if (!messageId) throw new FeishuApiError(path, -1, 200, "missing message_id in reply response", "remote_rejected");
	return {
		messageId,
		rootId: answer.data?.root_id,
		parentId: answer.data?.parent_id,
		threadId: answer.data?.thread_id,
		chatId: answer.data?.chat_id
	};
}
async function fetchFeishuMessageItems(credentials, messageId, signal) {
	const path = `/open-apis/im/v1/messages/${encodeURIComponent(messageId)}`;
	try {
		const answer = await requestJson(credentials, "GET", path, void 0, signal);
		return answer.data?.items ? [...answer.data.items] : [];
	} catch (error) {
		if (isFeishuGoneError(error) || error instanceof FeishuApiError && error.httpStatus === 404) return [];
		throw error;
	}
}
async function fetchFeishuMessage(credentials, messageId, signal) {
	const items = await fetchFeishuMessageItems(credentials, messageId, signal);
	return items.find((item) => item.message_id === messageId) ?? items[0] ?? null;
}
async function fetchFeishuMessages(credentials, containerId, options = {}, signal) {
	const containerType = options.containerType ?? "chat";
	const pageSize = Math.max(1, Math.min(options.limit ?? HISTORY_PAGE_MAX, HISTORY_PAGE_MAX));
	const params = new URLSearchParams({
		container_id_type: containerType,
		container_id: containerId,
		page_size: String(pageSize),
		sort_type: options.sortType ?? "ByCreateTimeDesc"
	});
	if (options.startTime) params.set("start_time", options.startTime);
	if (options.endTime) params.set("end_time", options.endTime);
	if (options.pageToken) params.set("page_token", options.pageToken);
	const path = `/open-apis/im/v1/messages?${params.toString()}`;
	try {
		const answer = await requestJson(credentials, "GET", path, void 0, signal);
		return answer.data?.items ? [...answer.data.items] : [];
	} catch (error) {
		if (isFeishuGoneError(error) || error instanceof FeishuApiError && error.httpStatus === 404) return [];
		throw error;
	}
}
async function readBoundedBytes(response, maxBytes) {
	const declared = response.headers.get("content-length");
	if (declared !== null) {
		const length = Number(declared);
		if (Number.isFinite(length) && length > maxBytes) throw new Error("attachment_too_large");
	}
	if (!response.body) {
		const bytes = new Uint8Array(await response.arrayBuffer());
		if (bytes.byteLength > maxBytes) throw new Error("attachment_too_large");
		return bytes;
	}
	const reader = response.body.getReader();
	const chunks = [];
	let total = 0;
	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			if (value) {
				total += value.byteLength;
				if (total > maxBytes) {
					await reader.cancel().catch(() => void 0);
					throw new Error("attachment_too_large");
				}
				chunks.push(value);
			}
		}
	} finally {
		reader.releaseLock();
	}
	const out = new Uint8Array(total);
	let offset = 0;
	for (const chunk of chunks) {
		out.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return out;
}
async function downloadFeishuAttachment(credentials, messageId, fileKey, signal, resourceType = "image") {
	const baseUrl = resolveFeishuBaseUrl(credentials.domain);
	const path = `/open-apis/im/v1/messages/${encodeURIComponent(messageId)}/resources/${encodeURIComponent(fileKey)}?type=${resourceType}`;
	const maxBytes = resourceType === "image" ? CHAT_IMAGE_MAX_BYTES : CHAT_FILE_MAX_BYTES;
	const timeoutMs = resourceType === "image" ? CHAT_IMAGE_TIMEOUT_MS : CHAT_FILE_TIMEOUT_MS;
	for (let attempt = 0; attempt < 2; attempt++) {
		let response = await rawFetch(baseUrl, path, {
			method: "GET",
			headers: { authorization: `Bearer ${await getTenantAccessToken(credentials, signal)}` },
			redirect: "manual"
		}, timeoutMs, signal);
		if (response.status >= 300 && response.status < 400) {
			const location = response.headers.get("location");
			if (!location) throw new FeishuApiError(path, 0, response.status, "redirect without location", "remote_rejected");
			const targetUrl = new URL(location, `${baseUrl}${path}`);
			if (targetUrl.protocol !== "https:" && targetUrl.protocol !== "http:" || targetUrl.username || targetUrl.password) throw new FeishuApiError(path, 0, 400, "invalid redirect target", "remote_rejected");
			const { signal: redirectSignal, cleanup } = composeSignal(timeoutMs, signal);
			try {
				response = await fetch(targetUrl, {
					method: "GET",
					redirect: "follow",
					signal: redirectSignal
				});
			} finally {
				cleanup();
			}
		}
		const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
		if (!response.ok || contentType.includes("application/json")) {
			try {
				await unwrapEnvelope(path, response);
			} catch (error) {
				if (attempt === 0 && error instanceof FeishuApiError && TOKEN_INVALID_CODES.has(error.feishuCode)) {
					invalidateTenantAccessToken(credentials);
					continue;
				}
				throw error;
			}
			throw new FeishuApiError(path, 0, response.status, "unexpected json response for attachment download", "remote_rejected");
		}
		return readBoundedBytes(response, maxBytes);
	}
	throw new FeishuApiError(path, -1, 401, "token_refresh_exhausted", "not_logged_in");
}
// src/channel/feishu/card.ts
function isRecord$1(value) {
	return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
function parseValueRecord(raw) {
	if (isRecord$1(raw)) return raw;
	if (typeof raw !== "string" || !raw.trim()) return null;
	try {
		const parsed = JSON.parse(raw);
		return isRecord$1(parsed) ? parsed : null;
	} catch {
		return null;
	}
}
function buildApprovalBodyMarkdown(approval, question) {
	const lines = [];
	if (approval.title?.trim()) lines.push(`**拟建工单：** ${approval.title.trim()}`);
	if (approval.projectId?.trim()) lines.push(`**所属项目：** \`${approval.projectId.trim()}\``);
	const detail = approval.summary?.trim() || question?.trim() || approval.question.trim();
	if (detail) {
		if (lines.length > 0) lines.push("");
		lines.push(detail);
	}
	return lines.join("\n") || "检测到可跟进事项，请确认是否创建工单。";
}
function buildFeishuApprovalCard(approval, question) {
	const headerTitle = approval.title?.trim() ? `建单确认 · ${approval.title.trim()}` : "建单确认";
	const markdown = buildApprovalBodyMarkdown(approval, question);
	const actions = [{
		tag: "button",
		text: {
			tag: "plain_text",
			content: "允许建单"
		},
		type: "primary",
		value: {
			action: "approve",
			askId: approval.askId,
			channelId: "feishu"
		}
	}, {
		tag: "button",
		text: {
			tag: "plain_text",
			content: "忽略"
		},
		type: "danger",
		value: {
			action: "reject",
			askId: approval.askId,
			channelId: "feishu"
		}
	}];
	return {
		config: {
			wide_screen_mode: true,
			update_multi: true
		},
		header: {
			title: {
				tag: "plain_text",
				content: headerTitle
			},
			template: "blue"
		},
		elements: [
			{
				tag: "markdown",
				content: markdown
			},
			{ tag: "hr" },
			{
				tag: "action",
				actions
			},
			{
				tag: "note",
				elements: [{
					tag: "plain_text",
					content: `也可引用回复「同意」或「忽略」（ID: ${approval.askId}）`
				}]
			}
		]
	};
}
function buildFeishuApprovalDecisionCard(summary, statusText) {
	const isApproved = summary.status === "approved";
	const isRejected = summary.status === "rejected";
	const template = isApproved ? "green" : isRejected ? "grey" : "blue";
	const titlePrefix = isApproved ? "已允许建单" : isRejected ? "已忽略建单" : "建单确认";
	const headerTitle = summary.title?.trim() ? `${titlePrefix} · ${summary.title.trim()}` : titlePrefix;
	const markdown = buildApprovalBodyMarkdown(summary);
	const noteParts = [statusText.trim() || titlePrefix];
	if (summary.decidedBy?.trim() && !noteParts[0].includes(summary.decidedBy.trim())) noteParts.push(`操作人：${summary.decidedBy.trim()}`);
	return {
		config: {
			wide_screen_mode: true,
			update_multi: true
		},
		header: {
			title: {
				tag: "plain_text",
				content: headerTitle
			},
			template
		},
		elements: [
			{
				tag: "markdown",
				content: markdown
			},
			{ tag: "hr" },
			{
				tag: "note",
				elements: [{
					tag: "plain_text",
					content: noteParts.join(" · ")
				}]
			}
		]
	};
}
function parseFeishuCardAction(event) {
	if (!isRecord$1(event)) return null;
	const header = isRecord$1(event.header) ? event.header : void 0;
	const body = isRecord$1(event.event) ? event.event : event;
	const actionObj = isRecord$1(body.action) ? body.action : isRecord$1(event.action) ? event.action : null;
	if (!actionObj) return null;
	const value = parseValueRecord(actionObj.value);
	if (!value) return null;
	if (typeof value.channelId === "string" && value.channelId !== "feishu") return null;
	const rawAction = typeof value.action === "string" ? value.action.trim().toLowerCase() : typeof value.decision === "string" ? value.decision.trim().toLowerCase() : "";
	let decision = null;
	if (rawAction === "approve" || rawAction === "approved") decision = "approve";
	else if (rawAction === "reject" || rawAction === "rejected" || rawAction === "ignore") decision = "reject";
	if (!decision) return null;
	const askId = typeof value.askId === "string" ? value.askId.trim() : "";
	if (!askId) return null;
	const operator = isRecord$1(body.operator) ? body.operator : isRecord$1(event.operator) ? event.operator : void 0;
	const senderId = typeof operator?.open_id === "string" && operator.open_id.trim() || typeof operator?.user_id === "string" && operator.user_id.trim() || typeof operator?.union_id === "string" && operator.union_id.trim() || typeof body.open_id === "string" && body.open_id.trim() || typeof body.user_id === "string" && body.user_id.trim() || "";
	if (!senderId) return null;
	const senderName = typeof operator?.name === "string" && operator.name.trim() ? operator.name.trim() : void 0;
	const context = isRecord$1(body.context) ? body.context : isRecord$1(event.context) ? event.context : void 0;
	const messageId = typeof context?.open_message_id === "string" && context.open_message_id.trim() || typeof body.open_message_id === "string" && body.open_message_id.trim() || typeof event.open_message_id === "string" && event.open_message_id.trim() || void 0;
	const chatId = typeof context?.open_chat_id === "string" && context.open_chat_id.trim() || typeof body.open_chat_id === "string" && body.open_chat_id.trim() || typeof event.open_chat_id === "string" && event.open_chat_id.trim() || void 0;
	const actionId = typeof header?.event_id === "string" && header.event_id.trim() || typeof event.event_id === "string" && event.event_id.trim() || typeof body.token === "string" && body.token.trim() || typeof event.token === "string" && event.token.trim() || void 0;
	const triggerId = typeof value.triggerId === "string" && value.triggerId.trim() ? value.triggerId.trim() : void 0;
	const threadId = typeof value.threadId === "string" && value.threadId.trim() ? value.threadId.trim() : void 0;
	return {
		...actionId ? { actionId } : {},
		askId,
		decision,
		senderId,
		...senderName ? { senderName } : {},
		...chatId ? { chatId } : {},
		...messageId ? { messageId } : {},
		...triggerId ? { triggerId } : {},
		...threadId ? { threadId } : {}
	};
}
// src/channel/feishu/normalize.ts
const MENTION_PLACEHOLDER_RE = /@_user_\d+/g;
const MENTION_ALL_RE = /@_all\b/g;
function isRecord(value) {
	return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
function parseJsonObject(raw) {
	if (isRecord(raw)) return raw;
	if (typeof raw !== "string" || !raw.trim()) return null;
	try {
		const parsed = JSON.parse(raw);
		return isRecord(parsed) ? parsed : null;
	} catch {
		return null;
	}
}
function extractMentions(rawMentions) {
	if (!Array.isArray(rawMentions)) return [];
	const out = [];
	for (const item of rawMentions) {
		if (!isRecord(item)) continue;
		const key = typeof item.key === "string" ? item.key : "";
		const name = typeof item.name === "string" && item.name.trim() ? item.name.trim() : void 0;
		let openId;
		let userId;
		let unionId;
		if (typeof item.id === "string" && item.id.trim()) openId = item.id.trim();
		else if (isRecord(item.id)) {
			openId = typeof item.id.open_id === "string" && item.id.open_id.trim() ? item.id.open_id.trim() : void 0;
			userId = typeof item.id.user_id === "string" && item.id.user_id.trim() ? item.id.user_id.trim() : void 0;
			unionId = typeof item.id.union_id === "string" && item.id.union_id.trim() ? item.id.union_id.trim() : void 0;
		}
		out.push({
			key,
			openId,
			userId,
			unionId,
			name
		});
	}
	return out;
}
function resolveMentionPlaceholders(text, mentions) {
	if (!text) return "";
	let resolved = text.replace(MENTION_ALL_RE, "@all");
	if (mentions.length === 0) return resolved;
	resolved = resolved.replace(MENTION_PLACEHOLDER_RE, (placeholder) => {
		const match = mentions.find((m) => m.key === placeholder);
		if (!match) return placeholder;
		const label = match.name || match.openId || match.userId || match.unionId;
		if (!label) return placeholder;
		return label.startsWith("@") ? label : `@${label}`;
	});
	return resolved;
}
function unwrapPostLocale(obj) {
	const candidate = isRecord(obj.post) ? obj.post : obj;
	if (Array.isArray(candidate.content) || typeof candidate.title === "string") return {
		title: typeof candidate.title === "string" ? candidate.title : "",
		content: Array.isArray(candidate.content) ? candidate.content : []
	};
	for (const locale of [
		"zh_cn",
		"en_us",
		"ja_jp"
	]) {
		const block = candidate[locale];
		if (isRecord(block) && (Array.isArray(block.content) || typeof block.title === "string")) return {
			title: typeof block.title === "string" ? block.title : "",
			content: Array.isArray(block.content) ? block.content : []
		};
	}
	for (const value of Object.values(candidate)) if (isRecord(value) && (Array.isArray(value.content) || typeof value.title === "string")) return {
		title: typeof value.title === "string" ? value.title : "",
		content: Array.isArray(value.content) ? value.content : []
	};
	return {
		title: "",
		content: []
	};
}
function flattenFeishuPost(content, rawMentions, messageId) {
	const parsed = parseJsonObject(content);
	if (!parsed) return {
		text: "",
		imageKeys: [],
		attachments: []
	};
	const mentions = extractMentions(rawMentions);
	const { title, content: paragraphs } = unwrapPostLocale(parsed);
	const imageKeys = [];
	const attachments = [];
	const lines = [];
	const trimmedTitle = resolveMentionPlaceholders(title, mentions).trim();
	if (trimmedTitle) lines.push(trimmedTitle);
	for (const paragraph of paragraphs) {
		if (!Array.isArray(paragraph)) continue;
		const parts = [];
		for (const rawEl of paragraph) {
			if (!isRecord(rawEl)) continue;
			const tag = typeof rawEl.tag === "string" ? rawEl.tag : "";
			if (tag === "text" || tag === "md") {
				const text = typeof rawEl.text === "string" ? rawEl.text : "";
				parts.push(resolveMentionPlaceholders(text, mentions));
				continue;
			}
			if (tag === "a") {
				const href = typeof rawEl.href === "string" ? rawEl.href.trim() : "";
				const rawText = typeof rawEl.text === "string" ? resolveMentionPlaceholders(rawEl.text, mentions).trim() : "";
				if (href && rawText && rawText !== href) parts.push(`[${rawText}](${href})`);
				else parts.push(href || rawText);
				continue;
			}
			if (tag === "at") {
				const userId = typeof rawEl.user_id === "string" ? rawEl.user_id.trim() : "";
				const userName = typeof rawEl.user_name === "string" ? rawEl.user_name.trim() : "";
				if (userId === "all" || userId === "all_members") {
					parts.push("@all");
					continue;
				}
				if (userId && MENTION_PLACEHOLDER_RE.test(userId)) {
					MENTION_PLACEHOLDER_RE.lastIndex = 0;
					parts.push(resolveMentionPlaceholders(userId, mentions));
					continue;
				}
				const matched = userId ? mentions.find((m) => m.openId === userId || m.userId === userId || m.unionId === userId || m.key === userId) : void 0;
				const label = userName || matched?.name || userId;
				if (label) parts.push(label.startsWith("@") ? label : `@${label}`);
				continue;
			}
			if (tag === "img") {
				const imageKey = typeof rawEl.image_key === "string" ? rawEl.image_key.trim() : "";
				if (imageKey) {
					imageKeys.push(imageKey);
					attachments.push({
						kind: "image",
						fileKey: imageKey,
						...messageId ? { messageId } : {}
					});
				}
				parts.push("[图片]");
				continue;
			}
			if (tag === "media") {
				const fileKey = typeof rawEl.file_key === "string" ? rawEl.file_key.trim() : "";
				const fileName = typeof rawEl.file_name === "string" && rawEl.file_name.trim() ? rawEl.file_name.trim() : void 0;
				if (fileKey) attachments.push({
					kind: "video",
					fileKey,
					...fileName ? { fileName } : {},
					...messageId ? { messageId } : {}
				});
				parts.push("[视频]");
				continue;
			}
			if (tag === "code_block") {
				const lang = typeof rawEl.language === "string" ? rawEl.language.trim() : "";
				const code = typeof rawEl.text === "string" ? rawEl.text : "";
				parts.push(`\n\`\`\`${lang}\n${code}\n\`\`\`\n`);
				continue;
			}
			if (tag === "hr") {
				parts.push("\n---\n");
				continue;
			}
			if (tag === "emotion") {
				const emoji = typeof rawEl.emoji_type === "string" && rawEl.emoji_type ? rawEl.emoji_type : "表情";
				parts.push(`[${emoji}]`);
				continue;
			}
			if (typeof rawEl.text === "string" && rawEl.text) parts.push(resolveMentionPlaceholders(rawEl.text, mentions));
		}
		const joined = parts.join("").trim();
		if (joined) lines.push(joined);
	}
	return {
		text: lines.join("\n").trim(),
		imageKeys,
		attachments
	};
}
function flattenFeishuContent(messageType, rawContent, mentions, rawMentions, messageId) {
	if (messageType === "system") return {
		text: "",
		attachments: [],
		drop: true
	};
	if (messageType === "text") {
		const parsed = parseJsonObject(rawContent);
		return {
			text: resolveMentionPlaceholders(typeof parsed?.text === "string" ? parsed.text : "", mentions).trim(),
			attachments: []
		};
	}
	if (messageType === "post") {
		const flattened = flattenFeishuPost(rawContent, rawMentions, messageId);
		return {
			text: flattened.text,
			attachments: flattened.attachments
		};
	}
	if (messageType === "image") {
		const parsed = parseJsonObject(rawContent);
		const imageKey = typeof parsed?.image_key === "string" ? parsed.image_key.trim() : "";
		if (!imageKey) return {
			text: "",
			attachments: [],
			drop: true
		};
		return {
			text: "",
			attachments: [{
				kind: "image",
				fileKey: imageKey,
				messageId
			}]
		};
	}
	if (messageType === "file") {
		const parsed = parseJsonObject(rawContent);
		const fileKey = typeof parsed?.file_key === "string" ? parsed.file_key.trim() : "";
		const fileName = typeof parsed?.file_name === "string" && parsed.file_name.trim() ? parsed.file_name.trim() : void 0;
		return {
			text: `[文件: ${fileName ?? "未命名"}]`,
			attachments: fileKey ? [{
				kind: "file",
				fileKey,
				...fileName ? { fileName } : {},
				messageId
			}] : []
		};
	}
	if (messageType === "audio") {
		const parsed = parseJsonObject(rawContent);
		const fileKey = typeof parsed?.file_key === "string" ? parsed.file_key.trim() : "";
		return {
			text: "[语音]",
			attachments: fileKey ? [{
				kind: "audio",
				fileKey,
				messageId
			}] : []
		};
	}
	if (messageType === "media") {
		const parsed = parseJsonObject(rawContent);
		const fileKey = typeof parsed?.file_key === "string" ? parsed.file_key.trim() : "";
		const fileName = typeof parsed?.file_name === "string" && parsed.file_name.trim() ? parsed.file_name.trim() : void 0;
		return {
			text: "[视频]",
			attachments: fileKey ? [{
				kind: "video",
				fileKey,
				...fileName ? { fileName } : {},
				messageId
			}] : []
		};
	}
	if (messageType === "sticker") return {
		text: "[表情]",
		attachments: []
	};
	if (messageType === "merge_forward") return {
		text: "[合并转发]",
		attachments: []
	};
	if (messageType === "share_chat") return {
		text: "[群名片]",
		attachments: []
	};
	if (messageType === "share_user") return {
		text: "[名片]",
		attachments: []
	};
	if (messageType === "interactive") {
		const parsed = parseJsonObject(rawContent);
		const title = isRecord(parsed?.header) && isRecord(parsed.header.title) && typeof parsed.header.title.content === "string" ? parsed.header.title.content.trim() : typeof parsed?.title === "string" ? parsed.title.trim() : "";
		return {
			text: title ? `[卡片: ${title}]` : "[卡片]",
			attachments: []
		};
	}
	return {
		text: `[未支持的消息类型: ${messageType}]`,
		attachments: []
	};
}
function toIsoTimestamp(raw) {
	if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
		const ms = raw < 1e10 ? raw * 1e3 : raw;
		return new Date(ms).toISOString();
	}
	if (typeof raw === "string" && raw.trim()) {
		const numeric = Number(raw.trim());
		if (Number.isFinite(numeric) && numeric > 0) {
			const ms = numeric < 1e10 ? numeric * 1e3 : numeric;
			return new Date(ms).toISOString();
		}
		const parsed = Date.parse(raw);
		if (Number.isFinite(parsed)) return new Date(parsed).toISOString();
	}
	return (/* @__PURE__ */ new Date()).toISOString();
}
function isBotMention$1(mention, ctx) {
	if (ctx.botOpenId) {
		if (mention.openId === ctx.botOpenId || mention.unionId === ctx.botOpenId || mention.userId === ctx.botOpenId) return true;
	}
	if (ctx.botAppId) {
		if (mention.openId === ctx.botAppId || mention.userId === ctx.botAppId) return true;
	}
	return false;
}
const ALL_MENTION_KEYS = /* @__PURE__ */ new Set([
	"@_all",
	"all",
	"all_members",
	"everyone"
]);
function isAllMention$1(mention) {
	return [
		mention.key,
		mention.openId,
		mention.userId,
		mention.unionId
	].some((value) => typeof value === "string" && ALL_MENTION_KEYS.has(value.toLowerCase()));
}
function resolveFeishuThreadRefId(scope, chatId, rootId, messageId) {
	if (scope === "direct") return `dm:${chatId}`;
	return `${chatId}:${rootId || messageId}`;
}
function normalizeFeishuMessage(event, ctx = {}) {
	if (!isRecord(event)) return null;
	const header = isRecord(event.header) ? event.header : void 0;
	if (header && typeof header.event_type === "string" && header.event_type !== "im.message.receive_v1") return null;
	const body = isRecord(event.event) ? event.event : event;
	const message = isRecord(body.message) ? body.message : void 0;
	if (!message) return null;
	const messageId = typeof message.message_id === "string" ? message.message_id.trim() : "";
	const chatId = typeof message.chat_id === "string" ? message.chat_id.trim() : "";
	const messageType = typeof message.message_type === "string" ? message.message_type.trim() : "";
	if (!messageId || !chatId || !messageType) return null;
	const scope = (typeof message.chat_type === "string" ? message.chat_type.trim() : "group") === "p2p" ? "direct" : "group";
	const sender = isRecord(body.sender) ? body.sender : void 0;
	const senderIds = isRecord(sender?.sender_id) ? sender.sender_id : void 0;
	const senderType = typeof sender?.sender_type === "string" ? sender.sender_type.trim() : "";
	const isBot = senderType === "app" || senderType === "bot";
	const openId = typeof senderIds?.open_id === "string" ? senderIds.open_id.trim() : "";
	const userId = typeof senderIds?.user_id === "string" ? senderIds.user_id.trim() : "";
	const unionId = typeof senderIds?.union_id === "string" ? senderIds.union_id.trim() : "";
	const senderId = openId || userId || unionId || (isBot ? "bot" : "");
	if (!senderId) return null;
	const senderName = typeof sender?.name === "string" && sender.name.trim() ? sender.name.trim() : senderId;
	const isSelf = Boolean(ctx.botOpenId && (openId === ctx.botOpenId || senderId === ctx.botOpenId) || ctx.botAppId && (userId === ctx.botAppId || senderId === ctx.botAppId));
	const rawMentions = Array.isArray(message.mentions) ? message.mentions : void 0;
	const mentions = extractMentions(rawMentions);
	const flattened = flattenFeishuContent(messageType, message.content, mentions, rawMentions, messageId);
	if (flattened.drop) return null;
	if (!flattened.text && flattened.attachments.length === 0) return null;
	const parentId = typeof message.parent_id === "string" && message.parent_id.trim() ? message.parent_id.trim() : void 0;
	const rootId = typeof message.root_id === "string" && message.root_id.trim() ? message.root_id.trim() : void 0;
	const replyToMessageId = parentId ?? rootId;
	const directMention = mentions.some((m) => isBotMention$1(m, ctx));
	const mentionedOthers = mentions.some((m) => !isBotMention$1(m, ctx) && !isAllMention$1(m));
	const quotedOwnMessage = Boolean(ctx.ownMessageIds && (parentId && ctx.ownMessageIds.has(parentId) || rootId && ctx.ownMessageIds.has(rootId)));
	const mentionedBot = directMention || quotedOwnMessage && !mentionedOthers;
	const eventIdRaw = typeof header?.event_id === "string" ? header.event_id.trim() : typeof event.event_id === "string" ? event.event_id.trim() : "";
	const refId = resolveFeishuThreadRefId(scope, chatId, rootId, messageId);
	const createdAt = toIsoTimestamp(message.create_time ?? header?.create_time ?? event.create_time);
	return {
		...eventIdRaw ? { eventId: eventIdRaw } : {},
		messageId,
		scope,
		chatId,
		senderId,
		senderName,
		...isBot ? { isBot: true } : {},
		...isSelf ? { isSelf: true } : {},
		mentionedBot,
		...mentionedOthers ? { mentionedOthers: true } : {},
		text: flattened.text,
		...flattened.attachments.length > 0 ? { attachments: flattened.attachments } : {},
		...replyToMessageId ? { replyToMessageId } : {},
		...rootId ? { rootId } : {},
		...parentId ? { parentId } : {},
		refId,
		createdAt
	};
}
function normalizeFeishuHistoryItem(item, subMessages) {
	const messageId = typeof item.message_id === "string" ? item.message_id.trim() : "";
	if (!messageId) return null;
	const senderId = item.sender?.id?.trim() || "unknown";
	const isBot = item.sender?.sender_type === "app" || item.sender?.sender_type === "bot";
	const parentId = item.parent_id?.trim() || void 0;
	const rootId = item.root_id?.trim() || void 0;
	const createdAt = toIsoTimestamp(item.create_time);
	const url = item.message_app_link?.trim() || void 0;
	if (item.deleted) return {
		messageId,
		senderId,
		senderName: senderId,
		...isBot ? { isBot: true } : {},
		text: "[消息已撤回]",
		createdAt,
		...parentId ?? rootId ? { replyToMessageId: parentId ?? rootId } : {},
		...rootId ? { rootId } : {},
		...parentId ? { parentId } : {},
		...url ? { url } : {}
	};
	const mentions = extractMentions(item.mentions);
	const msgType = item.msg_type?.trim() || "text";
	let text;
	if (msgType === "merge_forward" && subMessages && subMessages.length > 0) {
		const childLines = subMessages.filter((sub) => sub.message_id !== messageId && !sub.deleted).map((sub) => {
			const subMentions = extractMentions(sub.mentions);
			const subFlat = flattenFeishuContent(sub.msg_type ?? "text", sub.body?.content ?? "", subMentions, sub.mentions, sub.message_id);
			const subText = subFlat.text || (subFlat.attachments.length > 0 ? "[图片]" : "");
			const actor = sub.sender?.id?.trim() || "unknown";
			return subText ? `${actor}: ${subText}` : "";
		}).filter(Boolean);
		text = childLines.length > 0 ? `[合并转发]\n${childLines.join("\n")}` : "[合并转发]";
	} else {
		const flattened = flattenFeishuContent(msgType, item.body?.content ?? "", mentions, item.mentions, messageId);
		text = flattened.text || (flattened.attachments.length > 0 ? "[图片]" : "");
	}
	return {
		messageId,
		senderId,
		senderName: senderId,
		...isBot ? { isBot: true } : {},
		text,
		createdAt,
		...parentId ?? rootId ? { replyToMessageId: parentId ?? rootId } : {},
		...rootId ? { rootId } : {},
		...parentId ? { parentId } : {},
		...url ? { url } : {}
	};
}
// src/channel/feishu/driver.ts
const OWN_MESSAGE_FIFO_LIMIT = 256;
const WS_HANDSHAKE_TIMEOUT_MS = 15e3;
const WS_PING_TIMEOUT_SEC = 90;
const FEISHU_FORMAT_ERROR_CODE = 230001;
const FEISHU_APP_ID_RE = /^cli_[0-9a-f]{16}$/i;
const FEISHU_CAPABILITIES = [
	"text",
	"mention",
	"quote",
	"thread",
	"history",
	"interactive_card",
	"image_attachment",
	"file_attachment"
];
const ownMessageIds$1 = /* @__PURE__ */ new Set();
function rememberFeishuOwnMessage(messageId) {
	const trimmed = messageId.trim();
	if (!trimmed) return;
	if (ownMessageIds$1.has(trimmed)) {
		ownMessageIds$1.delete(trimmed);
		ownMessageIds$1.add(trimmed);
		return;
	}
	while (ownMessageIds$1.size >= OWN_MESSAGE_FIFO_LIMIT) {
		const oldest = ownMessageIds$1.values().next().value;
		if (oldest === void 0) break;
		ownMessageIds$1.delete(oldest);
	}
	ownMessageIds$1.add(trimmed);
}
function buildFeishuCardCallbackResponse(action, result) {
	const actor = result.summary?.decidedBy || action.senderName || action.senderId;
	if (result.status === "approved") return {
		toast: {
			type: "success",
			content: "已允许建单"
		},
		card: {
			type: "raw",
			data: buildFeishuApprovalDecisionCard(result.summary ?? {
				askId: action.askId,
				channelId: "feishu",
				threadId: action.threadId ?? "",
				triggerId: action.triggerId ?? "",
				question: "",
				status: "approved",
				decidedBy: actor,
				decidedOrigin: "channel",
				createdAt: (/* @__PURE__ */ new Date()).toISOString()
			}, actor ? `已允许建单 · 操作人：${actor}` : "已允许建单")
		}
	};
	if (result.status === "rejected") return {
		toast: {
			type: "info",
			content: "已忽略该建单请求"
		},
		card: {
			type: "raw",
			data: buildFeishuApprovalDecisionCard(result.summary ?? {
				askId: action.askId,
				channelId: "feishu",
				threadId: action.threadId ?? "",
				triggerId: action.triggerId ?? "",
				question: "",
				status: "rejected",
				decidedBy: actor,
				decidedOrigin: "channel",
				createdAt: (/* @__PURE__ */ new Date()).toISOString()
			}, actor ? `已忽略建单请求 · 操作人：${actor}` : "已忽略建单请求")
		}
	};
	if (result.status === "already_decided") {
		const statusText = result.summary?.status === "approved" ? "该建单请求已允许" : result.summary?.status === "rejected" ? "该建单请求已忽略" : "该建单请求已处理";
		return {
			toast: {
				type: "info",
				content: statusText
			},
			...result.summary ? { card: {
				type: "raw",
				data: buildFeishuApprovalDecisionCard(result.summary, statusText)
			} } : {}
		};
	}
	if (result.status === "denied") return { toast: {
		type: "error",
		content: "当前账号无权执行该操作"
	} };
	return { toast: {
		type: "warning",
		content: "未找到对应的待确认请求或已失效"
	} };
}
async function sendOutboundRequest(request, credentials, signal) {
	const replyTargetId = request.replyToMessageId ?? (request.scope === "group" ? request.rootId : void 0);
	const replyInThread = request.scope === "group";
	let msgType;
	let content;
	if (request.kind === "approval" && request.approval) {
		msgType = "interactive";
		content = buildFeishuApprovalCard(request.approval, request.rawMessage || request.approval.question);
	} else {
		const formatted = formatFeishuTextOrPost(request.text);
		msgType = formatted.msgType;
		content = formatted.content;
	}
	const dispatchOnce = async (targetMsgType, targetContent, inboxKey) => {
		if (replyTargetId) return replyFeishuMessage(credentials, {
			messageId: replyTargetId,
			msgType: targetMsgType,
			content: targetContent,
			replyInThread,
			inboxId: inboxKey
		}, signal);
		return sendFeishuMessage(credentials, {
			chatId: request.chatId,
			msgType: targetMsgType,
			content: targetContent,
			inboxId: inboxKey
		}, signal);
	};
	try {
		const sent = await dispatchOnce(msgType, content, request.inboxId);
		rememberFeishuOwnMessage(sent.messageId);
		return { remoteId: sent.messageId };
	} catch (error) {
		if (msgType !== "text" && error instanceof FeishuApiError && error.feishuCode === FEISHU_FORMAT_ERROR_CODE) {
			const fallback = await dispatchOnce("text", { text: request.text }, `${request.inboxId}:txt`);
			rememberFeishuOwnMessage(fallback.messageId);
			return {
				remoteId: fallback.messageId,
				usedFallback: true
			};
		}
		throw error;
	}
}
function sortHistoryChronologically(items) {
	return [...items].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.messageId.localeCompare(b.messageId));
}
async function fetchFeishuHistory(query, credentials, signal) {
	if (query.mode === "message" || query.mode === "parent" || query.mode === "root") {
		const targetId = query.mode === "parent" ? query.parentId ?? query.messageId : query.mode === "root" ? query.rootId ?? query.messageId : query.messageId;
		if (!targetId) return [];
		const rawItems = await fetchFeishuMessageItems(credentials, targetId, signal);
		if (rawItems.length === 0) return [];
		const normalized = normalizeFeishuHistoryItem(rawItems.find((item) => item.message_id === targetId) ?? rawItems[0], rawItems.length > 1 ? rawItems : void 0);
		return normalized ? [normalized] : [];
	}
	if (query.mode === "thread") {
		const limit = Math.max(1, Math.min(query.limit ?? 50, 50));
		let omtThreadId = query.rootId?.startsWith("omt_") ? query.rootId : void 0;
		const anchorMessageId = query.messageId ?? (query.rootId && !query.rootId.startsWith("omt_") ? query.rootId : void 0);
		if (!omtThreadId && anchorMessageId) {
			const anchor = await fetchFeishuMessage(credentials, anchorMessageId, signal);
			if (anchor?.thread_id) omtThreadId = anchor.thread_id;
		}
		if (omtThreadId) return sortHistoryChronologically((await fetchFeishuMessages(credentials, omtThreadId, {
			containerType: "thread",
			limit,
			sortType: "ByCreateTimeAsc"
		}, signal)).map((item) => normalizeFeishuHistoryItem(item)).filter((item) => item !== null));
		const chronological = [...await fetchFeishuMessages(credentials, query.chatId, {
			containerType: "chat",
			limit,
			sortType: "ByCreateTimeDesc"
		}, signal)].reverse().map((item) => normalizeFeishuHistoryItem(item)).filter((item) => item !== null);
		if (query.scope === "group" && query.rootId) {
			const matching = chronological.filter((item) => item.messageId === query.rootId || item.rootId === query.rootId || item.parentId === query.rootId);
			if (matching.length > 0) return sortHistoryChronologically(matching);
		}
		return sortHistoryChronologically(chronological);
	}
	const halfWindow = Math.max(1, Math.min(25, Math.ceil((query.limit ?? 11) / 2)));
	const anchor = query.messageId ? await fetchFeishuMessage(credentials, query.messageId, signal) : null;
	const anchorTimeNum = anchor?.create_time ? Number(anchor.create_time) : NaN;
	if (Number.isFinite(anchorTimeNum) && anchorTimeNum > 0) {
		const anchorSeconds = anchorTimeNum < 1e10 ? anchorTimeNum : anchorTimeNum / 1e3;
		const [earlier, later] = await Promise.all([fetchFeishuMessages(credentials, query.chatId, {
			containerType: "chat",
			endTime: String(Math.ceil(anchorSeconds)),
			sortType: "ByCreateTimeDesc",
			limit: halfWindow + 1
		}, signal), fetchFeishuMessages(credentials, query.chatId, {
			containerType: "chat",
			startTime: String(Math.floor(anchorSeconds)),
			sortType: "ByCreateTimeAsc",
			limit: halfWindow + 1
		}, signal)]);
		const seen = /* @__PURE__ */ new Set();
		const combined = [];
		for (const raw of [...earlier.reverse(), ...later]) {
			if (!raw.message_id || seen.has(raw.message_id)) continue;
			seen.add(raw.message_id);
			const item = normalizeFeishuHistoryItem(raw);
			if (item) combined.push(item);
		}
		return sortHistoryChronologically(combined);
	}
	return sortHistoryChronologically([...await fetchFeishuMessages(credentials, query.chatId, {
		containerType: "chat",
		limit: Math.max(1, Math.min(query.limit ?? 20, 50)),
		sortType: "ByCreateTimeDesc"
	}, signal)].reverse().map((item) => normalizeFeishuHistoryItem(item)).filter((item) => item !== null));
}
const feishuDriver = {
	id: "feishu",
	name: "飞书",
	capabilities: FEISHU_CAPABILITIES,
	async probe(credentials, signal) {
		return fetchBotInfo(credentials, signal);
	},
	async connect(credentials, hooks, signal) {
		signal?.throwIfAborted();
		const appId = credentials.appId.trim();
		const appSecret = credentials.appSecret.trim();
		if (!appId || !appSecret) throw new ChannelError("not_logged_in");
		if (!FEISHU_APP_ID_RE.test(appId)) throw new FeishuApiError("ws", 10003, 400, "invalid Feishu App ID format (expected cli_ followed by 16 hex characters)", "not_logged_in");
		const botProfile = await fetchBotInfo(credentials, signal);
		signal?.throwIfAborted();
		let stopped = false;
		let currentStatus = {
			status: "connecting",
			botId: botProfile.botId,
			botName: botProfile.botName,
			botAvatar: botProfile.botAvatar ?? null,
			lastError: null
		};
		hooks.onStatusChange({ ...currentStatus });
		const lark = await import("@larksuiteoapi/node-sdk");
		signal?.throwIfAborted();
		const dispatcher = new lark.EventDispatcher({ loggerLevel: lark.LoggerLevel.warn });
		dispatcher.register({
			"im.message.receive_v1": async (data) => {
				if (stopped) return;
				const normalized = normalizeFeishuMessage(data, {
					botOpenId: botProfile.botId,
					botAppId: appId,
					ownMessageIds: ownMessageIds$1
				});
				if (!normalized) return;
				if (normalized.isSelf && normalized.messageId) {
					rememberFeishuOwnMessage(normalized.messageId);
					return;
				}
				await hooks.onMessage(normalized);
			},
			"card.action.trigger": async (data) => {
				if (stopped) return void 0;
				const action = parseFeishuCardAction(data);
				if (!action) return void 0;
				return buildFeishuCardCallbackResponse(action, await hooks.onInteraction(action));
			}
		});
		const domain = resolveFeishuBaseUrl(credentials.domain);
		let wsClient = null;
		await new Promise((resolve, reject) => {
			let settled = false;
			let timer;
			const cleanupHandshake = () => {
				if (timer !== void 0) {
					clearTimeout(timer);
					timer = void 0;
				}
				signal?.removeEventListener("abort", onAbort);
			};
			const failHandshake = (err) => {
				if (settled) return;
				settled = true;
				cleanupHandshake();
				stopped = true;
				wsClient?.close({ force: true });
				wsClient = null;
				currentStatus = {
					...currentStatus,
					status: "error",
					lastError: err.message
				};
				hooks.onStatusChange({ ...currentStatus });
				reject(err);
			};
			function onAbort() {
				const reason = signal?.reason instanceof Error ? signal.reason : new DOMException("The operation was aborted.", "AbortError");
				failHandshake(reason);
			}
			signal?.addEventListener("abort", onAbort, { once: true });
			timer = setTimeout(() => {
				failHandshake(/* @__PURE__ */ new Error(`Feishu WebSocket handshake timed out after ${WS_HANDSHAKE_TIMEOUT_MS}ms`));
			}, WS_HANDSHAKE_TIMEOUT_MS);
			const client = new lark.WSClient({
				appId,
				appSecret,
				domain,
				loggerLevel: lark.LoggerLevel.warn,
				autoReconnect: true,
				handshakeTimeoutMs: WS_HANDSHAKE_TIMEOUT_MS,
				wsConfig: { pingTimeout: WS_PING_TIMEOUT_SEC },
				onReady: () => {
					if (stopped) return;
					currentStatus = {
						...currentStatus,
						status: "connected",
						lastConnectedAt: (/* @__PURE__ */ new Date()).toISOString(),
						lastError: null
					};
					hooks.onStatusChange({ ...currentStatus });
					if (!settled) {
						settled = true;
						cleanupHandshake();
						resolve();
					}
				},
				onReconnecting: () => {
					if (stopped) return;
					currentStatus = {
						...currentStatus,
						status: "connecting"
					};
					hooks.onStatusChange({ ...currentStatus });
				},
				onReconnected: () => {
					if (stopped) return;
					currentStatus = {
						...currentStatus,
						status: "connected",
						lastConnectedAt: (/* @__PURE__ */ new Date()).toISOString(),
						lastError: null
					};
					hooks.onStatusChange({ ...currentStatus });
				},
				onError: (err) => {
					if (stopped) return;
					if (!settled) {
						failHandshake(err);
						return;
					}
					currentStatus = {
						...currentStatus,
						status: "error",
						lastError: err.message
					};
					hooks.onStatusChange({ ...currentStatus });
				}
			});
			wsClient = client;
			client.start({ eventDispatcher: dispatcher }).then(() => {
				if (!stopped && !settled && client.getConnectionStatus().state === "connected") {
					currentStatus = {
						...currentStatus,
						status: "connected",
						lastConnectedAt: (/* @__PURE__ */ new Date()).toISOString(),
						lastError: null
					};
					hooks.onStatusChange({ ...currentStatus });
					settled = true;
					cleanupHandshake();
					resolve();
				}
			}).catch((err) => {
				failHandshake(err instanceof Error ? err : new Error(String(err)));
			});
		});
		return {
			status() {
				return { ...currentStatus };
			},
			async send(request, sendSignal) {
				return sendOutboundRequest(request, credentials, sendSignal);
			},
			async stop() {
				if (stopped) return;
				stopped = true;
				const current = wsClient;
				wsClient = null;
				current?.close({ force: true });
				currentStatus = {
					...currentStatus,
					status: "disconnected"
				};
				hooks.onStatusChange({ ...currentStatus });
			}
		};
	},
	async send(request, credentials, signal) {
		return sendOutboundRequest(request, credentials, signal);
	},
	async downloadAttachment(attachment, credentials, signal) {
		const fileKey = attachment.fileKey?.trim() ?? "";
		const messageId = attachment.messageId?.trim() ?? "";
		if (!fileKey || !messageId) throw new FeishuApiError("im/v1/messages/resources", 0, 400, "missing messageId or fileKey for Feishu attachment", "remote_rejected");
		return downloadFeishuAttachment(credentials, messageId, fileKey, signal, attachment.kind === "image" ? "image" : "file");
	},
	async fetchHistory(query, credentials, signal) {
		return fetchFeishuHistory(query, credentials, signal);
	},
	isGoneError: isFeishuGoneError,
	resolveThreadRef(message) {
		return {
			refId: message.refId || resolveFeishuThreadRefId(message.scope, message.chatId, message.rootId, message.messageId),
			...message.chatTitle ? { title: message.chatTitle } : {},
			...message.url ? { url: message.url } : {}
		};
	}
};
// src/channel/qq/keyboard.ts
function nonEmpty$2(value) {
	if (typeof value !== "string") return void 0;
	return value.trim() || void 0;
}
function buildQqApprovalKeyboard(approval) {
	const approvePayload = {
		t: "approval",
		a: "approve",
		id: approval.askId
	};
	const rejectPayload = {
		t: "approval",
		a: "reject",
		id: approval.askId
	};
	return { content: { rows: [{ buttons: [{
		id: "approval-approve",
		render_data: {
			label: "允许建单",
			visited_label: "已允许",
			style: 1
		},
		action: {
			type: 1,
			permission: { type: 2 },
			click_limit: 1,
			data: JSON.stringify(approvePayload)
		},
		group_id: "approval"
	}, {
		id: "approval-reject",
		render_data: {
			label: "忽略",
			visited_label: "已忽略",
			style: 0
		},
		action: {
			type: 1,
			permission: { type: 2 },
			click_limit: 1,
			data: JSON.stringify(rejectPayload)
		},
		group_id: "approval"
	}] }] } };
}
function formatQqApprovalMarkdown(approval, question) {
	const lines = [approval.title ? `**【建单确认】${approval.title}**` : "**【建单确认】检测到可跟进事项**"];
	if (approval.projectId) lines.push(`项目：\`${approval.projectId}\``);
	const detail = nonEmpty$2(approval.summary) ?? nonEmpty$2(question);
	if (detail) {
		lines.push("");
		lines.push(detail);
	}
	lines.push("");
	lines.push("> 请点击下方按钮，或引用本消息回复「允许」或「忽略」。");
	return lines.join("\n");
}
function formatQqApprovalFallbackText(approval, question) {
	const lines = [approval.title ? `【建单确认】${approval.title}` : "【建单确认】检测到可跟进事项"];
	if (approval.projectId) lines.push(`项目：${approval.projectId}`);
	const detail = nonEmpty$2(approval.summary) ?? nonEmpty$2(question);
	if (detail) lines.push(detail);
	lines.push("");
	lines.push("请引用本消息回复「允许」确认建单，或回复「忽略」取消。");
	return lines.join("\n");
}
function parseQqInteractionAction(event) {
	const rawData = nonEmpty$2(event?.data?.resolved?.button_data);
	if (!rawData) return null;
	let parsed;
	try {
		parsed = JSON.parse(rawData);
	} catch {
		return null;
	}
	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
	const record = parsed;
	if (record.t !== "approval") return null;
	if (record.a !== "approve" && record.a !== "reject") return null;
	const askId = nonEmpty$2(record.id);
	if (!askId) return null;
	const senderId = nonEmpty$2(event.group_member_openid) ?? nonEmpty$2(event.user_openid) ?? nonEmpty$2(event.data?.resolved?.user_id);
	if (!senderId) return null;
	const chatId = nonEmpty$2(event.group_openid) ?? nonEmpty$2(event.channel_id) ?? nonEmpty$2(event.user_openid) ?? senderId;
	const actionId = nonEmpty$2(event.id);
	const messageId = nonEmpty$2(event.data?.resolved?.message_id);
	const createdAt = nonEmpty$2(event.timestamp);
	return {
		...actionId ? { actionId } : {},
		askId,
		decision: record.a,
		senderId,
		...chatId ? { chatId } : {},
		...messageId ? { messageId } : {},
		...createdAt ? { createdAt } : {}
	};
}
// src/channel/qq/normalize.ts
function nonEmpty$1(value) {
	if (typeof value !== "string") return void 0;
	return value.trim() || void 0;
}
function asRecord(value) {
	if (!value || typeof value !== "object" || Array.isArray(value)) return void 0;
	return value;
}
function normalizeAttachmentUrl(url) {
	const trimmed = nonEmpty$1(url);
	if (!trimmed) return void 0;
	return trimmed.startsWith("//") ? `https:${trimmed}` : trimmed;
}
function classifyAttachmentKind(contentType) {
	const lower = contentType?.trim().toLowerCase() ?? "";
	if (!lower) return "file";
	if (lower === "image" || lower.startsWith("image/")) return "image";
	if (lower === "audio" || lower.startsWith("audio/") || lower === "voice" || lower.startsWith("voice/")) return "audio";
	if (lower === "video" || lower.startsWith("video/")) return "video";
	return "file";
}
function hasBotMentionInText(content, botAppId) {
	if (!content || !botAppId) return false;
	const escaped = botAppId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	return new RegExp(`<@!?${escaped}>`).test(content);
}
const ALL_MENTION_IDS = /* @__PURE__ */ new Set([
	"all",
	"all_members",
	"everyone"
]);
function isAllMention(mention) {
	return [
		mention.id,
		mention.user_openid,
		mention.member_openid
	].some((value) => typeof value === "string" && ALL_MENTION_IDS.has(value.toLowerCase()));
}
/** 只有明确指向 bot 的 @ 才算点名：is_you 是平台确认，其余按 botAppId 比对，确认不了就返回 false。 */
function isBotMention(mention, botAppId) {
	if (mention.is_you === true) return true;
	if (!botAppId) return false;
	return mention.id === botAppId || mention.user_openid === botAppId || mention.member_openid === botAppId;
}
function formatQuoteBlock$1(quoteText) {
	const lines = quoteText.split(/\r?\n/).map((line) => line.trimEnd());
	while (lines.length > 0 && !lines[0].trim()) lines.shift();
	while (lines.length > 0 && !lines.at(-1).trim()) lines.pop();
	if (lines.length === 0) return "";
	return lines.map((line) => `> ${line}`).join("\n");
}
function extractQuoteInfo(mCtx, rawRecord, opts) {
	const msg = mCtx.message;
	const stateQuote = mCtx.state?.quote;
	const explicitRefMessageId = nonEmpty$1(asRecord(rawRecord?.message_reference)?.message_id);
	const rawElements = Array.isArray(msg.msgElements) ? msg.msgElements : Array.isArray(rawRecord?.msg_elements) ? rawRecord.msg_elements : void 0;
	const ext = asRecord(rawRecord?.message_scene)?.ext;
	const messageType = typeof rawRecord?.message_type === "number" ? rawRecord.message_type : void 0;
	const refKey = nonEmpty$1(stateQuote?.refKey) ?? nonEmpty$1(msg.refMsgIdx) ?? nonEmpty$1(parseRefIndices(Array.isArray(ext) ? ext : void 0, messageType, rawElements).refMsgIdx) ?? (messageType === void 0 ? nonEmpty$1(rawElements?.[0]?.msg_idx) : void 0) ?? explicitRefMessageId;
	const entryFromState = stateQuote?.entry;
	const entryFromStore = !entryFromState && refKey ? opts?.refStore?.get(refKey) : void 0;
	const resolvedEntry = entryFromState ?? entryFromStore;
	const replyToMessageId = nonEmpty$1(resolvedEntry?.messageId) ?? explicitRefMessageId ?? refKey;
	let quoteText = nonEmpty$1(stateQuote?.text) ?? nonEmpty$1(stateQuote?.rawContent) ?? nonEmpty$1(resolvedEntry?.content);
	if (!quoteText && refKey && rawElements && rawElements.length > 0) quoteText = nonEmpty$1(rawElements[0]?.content);
	if (quoteText === "[empty message]") quoteText = void 0;
	const quotedBotEntry = resolvedEntry?.isBot === true;
	return {
		...quoteText ? { quoteText } : {},
		...replyToMessageId ? { replyToMessageId } : {},
		...refKey ? { refKey } : {},
		quotedBotEntry
	};
}
function extractAttachments(msg, rawRecord, messageId) {
	const rawList = Array.isArray(msg.attachments) ? msg.attachments : Array.isArray(rawRecord?.attachments) ? rawRecord.attachments : [];
	const attachments = [];
	for (const item of rawList) {
		if (!item || typeof item !== "object") continue;
		const kind = classifyAttachmentKind(item.content_type);
		const url = normalizeAttachmentUrl(item.url);
		const fileName = nonEmpty$1(item.filename);
		const mimeType = nonEmpty$1(item.content_type);
		const size = typeof item.size === "number" && Number.isFinite(item.size) && item.size >= 0 ? item.size : void 0;
		if (!url && !fileName && !mimeType && size === void 0) continue;
		attachments.push({
			kind,
			...url ? { url } : {},
			messageId,
			...fileName ? { fileName } : {},
			...mimeType && mimeType.includes("/") ? { mimeType } : {},
			...size !== void 0 ? { size } : {}
		});
	}
	return attachments;
}
function normalizeQqMessage(mCtx, opts) {
	const msg = mCtx.message;
	const rawRecord = asRecord(msg.raw);
	const rawAuthor = asRecord(rawRecord?.author);
	const messageId = nonEmpty$1(msg.messageId) ?? nonEmpty$1(rawRecord?.id);
	if (!messageId) return null;
	const eventType = nonEmpty$1(msg.rawEventType);
	const kind = nonEmpty$1(msg.kind)?.toLowerCase();
	const scope = kind === "c2c" || kind === "dm" || eventType === "C2C_MESSAGE_CREATE" || eventType === "DIRECT_MESSAGE_CREATE" ? "direct" : "group";
	const memberOpenid = nonEmpty$1(rawAuthor?.member_openid);
	const userOpenid = nonEmpty$1(rawAuthor?.user_openid);
	const authorId = nonEmpty$1(rawAuthor?.id) ?? nonEmpty$1(msg.author?.id) ?? nonEmpty$1(msg.senderId);
	const senderId = scope === "direct" ? userOpenid ?? memberOpenid ?? authorId : memberOpenid ?? userOpenid ?? authorId;
	if (!senderId) return null;
	const groupOpenid = nonEmpty$1(msg.groupOpenid) ?? nonEmpty$1(rawRecord?.group_openid) ?? nonEmpty$1(msg.channelId) ?? nonEmpty$1(rawRecord?.channel_id) ?? nonEmpty$1(msg.guildId) ?? nonEmpty$1(rawRecord?.guild_id);
	if (scope === "group" && !groupOpenid) return null;
	const chatId = scope === "group" ? groupOpenid : senderId;
	const senderName = nonEmpty$1(msg.author?.name) ?? nonEmpty$1(msg.senderName) ?? nonEmpty$1(rawAuthor?.username) ?? nonEmpty$1(rawAuthor?.nickname) ?? senderId;
	const isBot = Boolean(msg.author?.isBot ?? msg.senderIsBot ?? rawAuthor?.bot);
	const botAppId = nonEmpty$1(opts?.botAppId) ?? nonEmpty$1(mCtx.bot?.appId);
	const quote = extractQuoteInfo(mCtx, rawRecord, opts);
	const ownIds = opts?.ownMessageIds;
	const quotedOwnMessage = Boolean(quote.quotedBotEntry || ownIds && quote.replyToMessageId && ownIds.has(quote.replyToMessageId) || ownIds && quote.refKey && ownIds.has(quote.refKey));
	const mentions = Array.isArray(msg.mentions) ? msg.mentions : Array.isArray(rawRecord?.mentions) ? rawRecord.mentions : [];
	const mentionedBotInArray = mentions.some((m) => Boolean(m) && isBotMention(m, botAppId));
	const mentionedOthers = mentions.some((m) => Boolean(m) && !isBotMention(m, botAppId) && !isAllMention(m));
	const rawTextContent = typeof rawRecord?.content === "string" ? rawRecord.content : void 0;
	const mentionedBot = scope === "direct" || mentionedBotInArray || hasBotMentionInText(msg.content, botAppId) || hasBotMentionInText(rawTextContent, botAppId) || quotedOwnMessage && !mentionedOthers;
	const botMentionIds = [botAppId, ...mentions.filter((m) => m && (m.is_you === true || m.bot === true)).flatMap((m) => [
		m.id,
		m.user_openid,
		m.member_openid
	])];
	const cleanedText = stripQqMentions(msg.content ?? rawTextContent ?? "", botMentionIds);
	const cleanedQuote = quote.quoteText ? stripQqMentions(quote.quoteText, botMentionIds) : "";
	const quoteBlock = cleanedQuote ? formatQuoteBlock$1(cleanedQuote) : "";
	const text = quoteBlock && cleanedText ? `${quoteBlock}\n${cleanedText}` : cleanedText || quoteBlock;
	const attachments = extractAttachments(msg, rawRecord, messageId);
	const refId = scope === "direct" ? `c2c:${senderId}` : `group:${groupOpenid}`;
	const createdAt = nonEmpty$1(msg.timestamp) ?? nonEmpty$1(rawRecord?.timestamp) ?? (/* @__PURE__ */ new Date()).toISOString();
	return {
		messageId,
		scope,
		chatId,
		senderId,
		senderName,
		isBot,
		mentionedBot,
		...mentionedOthers ? { mentionedOthers: true } : {},
		text,
		...quote.replyToMessageId || quoteBlock ? { replyText: cleanedText } : {},
		...attachments.length > 0 ? { attachments } : {},
		...quote.replyToMessageId ? { replyToMessageId: quote.replyToMessageId } : {},
		refId,
		createdAt,
		...rawRecord ? { raw: rawRecord } : {}
	};
}
function normalizeQqOutboundResult(response) {
	const refIdx = nonEmpty$1(response.ext_info?.ref_idx);
	const remoteId = nonEmpty$1(response.id) ?? refIdx ?? "";
	return {
		remoteId,
		...refIdx && refIdx !== remoteId ? { remoteIdAliases: [refIdx] } : {}
	};
}
function sanitizeQqPlainText(raw) {
	const normalized = raw.replace(/\r\n?/g, "\n");
	return normalized.replace(/^```[^\n`]*\n?/gm, "").replace(/```/g, "").replace(/`([^`\n]+)`/g, "$1").replace(/\[([^\]\n]+)\]\(https?:\/\/[^)\s]+\)/g, "$1").replace(/\*\*([^*\n]+)\*\*/g, "$1").replace(/(^|[\s(（])__([^_\n]+)__(?=$|[\s.,!?，。！？)）])/g, "$1$2").replace(/^\s{0,3}#{1,6}\s+/gm, "").replace(/^\s*[-*+]\s+/gm, "").replace(/\n{3,}/g, "\n\n").trim() || normalized.trim();
}
function normalizeQqScope(scope) {
	return scope === "group" ? "group" : "c2c";
}
var MsgIdCache = class {
	maxPerTarget;
	maxTargets;
	groupTtlMs;
	c2cTtlMs;
	entries = /* @__PURE__ */ new Map();
	constructor(options) {
		this.maxPerTarget = options?.maxPerTarget ?? 10;
		this.maxTargets = options?.maxTargets ?? 200;
		this.groupTtlMs = options?.groupTtlMs ?? 3e5;
		this.c2cTtlMs = options?.c2cTtlMs ?? 18e5;
	}
	key(scope, targetId) {
		return `${normalizeQqScope(scope)}:${targetId}`;
	}
	ttlFor(scope) {
		return normalizeQqScope(scope) === "group" ? this.groupTtlMs : this.c2cTtlMs;
	}
	record(scope, targetId, id, kind = "msg", nowMs = Date.now()) {
		const trimmedTarget = targetId.trim();
		const trimmedId = id.trim();
		if (!trimmedTarget || !trimmedId) return;
		const mapKey = this.key(scope, trimmedTarget);
		const existing = this.entries.get(mapKey);
		if (existing) {
			this.entries.delete(mapKey);
			const deduped = existing.filter((item) => item.id !== trimmedId);
			deduped.push({
				id: trimmedId,
				kind,
				at: nowMs
			});
			while (deduped.length > this.maxPerTarget) deduped.shift();
			this.entries.set(mapKey, deduped);
			return;
		}
		this.entries.set(mapKey, [{
			id: trimmedId,
			kind,
			at: nowMs
		}]);
		while (this.entries.size > this.maxTargets) {
			const oldestKey = this.entries.keys().next().value;
			if (oldestKey === void 0) break;
			this.entries.delete(oldestKey);
		}
	}
	recordMessage(scope, targetId, msgId, nowMs = Date.now()) {
		this.record(scope, targetId, msgId, "msg", nowMs);
	}
	recordEvent(scope, targetId, eventId, nowMs = Date.now()) {
		this.record(scope, targetId, eventId, "event", nowMs);
	}
	list(scope, targetId, nowMs = Date.now()) {
		const trimmedTarget = targetId.trim();
		if (!trimmedTarget) return [];
		const bucket = this.entries.get(this.key(scope, trimmedTarget));
		if (!bucket || bucket.length === 0) return [];
		const ttl = this.ttlFor(scope);
		const valid = [];
		for (let i = bucket.length - 1; i >= 0; i -= 1) {
			const item = bucket[i];
			if (nowMs - item.at < ttl) valid.push(item);
		}
		return valid;
	}
	hasValid(scope, targetId, id, nowMs = Date.now()) {
		if (!id) return false;
		return this.list(scope, targetId, nowMs).some((item) => item.id === id);
	}
	clear() {
		this.entries.clear();
	}
};
var ReplyLimiter = class {
	limit;
	ttlMs;
	maxTracked;
	states = /* @__PURE__ */ new Map();
	constructor(options) {
		this.limit = options?.limit ?? 4;
		this.ttlMs = options?.ttlMs ?? 36e5;
		this.maxTracked = options?.maxTracked ?? 1e4;
	}
	check(id, nowMs = Date.now()) {
		if (!id) return {
			allowed: false,
			remaining: 0,
			nextSeq: 1,
			fallbackReason: "limit_exceeded"
		};
		const tracked = this.states.get(id);
		if (!tracked) return {
			allowed: true,
			remaining: this.limit,
			nextSeq: 1
		};
		if (nowMs - tracked.firstSeenAt >= this.ttlMs) {
			this.states.delete(id);
			return {
				allowed: false,
				remaining: 0,
				nextSeq: tracked.seq + 1,
				fallbackReason: "expired"
			};
		}
		const remaining = Math.max(0, this.limit - tracked.count);
		if (remaining <= 0) return {
			allowed: false,
			remaining: 0,
			nextSeq: tracked.seq + 1,
			fallbackReason: "limit_exceeded"
		};
		return {
			allowed: true,
			remaining,
			nextSeq: tracked.seq + 1
		};
	}
	record(id, nowMs = Date.now()) {
		const existing = this.states.get(id);
		if (existing) {
			existing.count += 1;
			existing.seq += 1;
			return existing.seq;
		}
		while (this.states.size >= this.maxTracked) {
			const oldestKey = this.states.keys().next().value;
			if (oldestKey === void 0) break;
			this.states.delete(oldestKey);
		}
		this.states.set(id, {
			count: 1,
			seq: 1,
			firstSeenAt: nowMs
		});
		return 1;
	}
	consume(id, nowMs = Date.now()) {
		const status = this.check(id, nowMs);
		if (!status.allowed) return {
			...status,
			msgSeq: status.nextSeq
		};
		const msgSeq = this.record(id, nowMs);
		return {
			allowed: true,
			remaining: Math.max(0, status.remaining - 1),
			nextSeq: msgSeq + 1,
			msgSeq
		};
	}
	clear() {
		this.states.clear();
	}
};
function resolveReplyTarget(input) {
	const nowMs = input.nowMs ?? Date.now();
	const scope = normalizeQqScope(input.scope);
	const targetId = input.targetId.trim();
	const allowEvent = input.allowEvent !== false;
	const cached = input.cache.list(scope, targetId, nowMs);
	const candidates = [];
	const explicitId = input.explicitMsgId?.trim();
	if (explicitId) {
		const explicitHit = cached.find((item) => item.id === explicitId);
		if (explicitHit) candidates.push(explicitHit);
	}
	for (const item of cached) {
		if (explicitId && item.id === explicitId) continue;
		candidates.push(item);
	}
	for (const candidate of candidates) {
		if (candidate.kind === "event" && !allowEvent) continue;
		const consumed = input.limiter.consume(candidate.id, nowMs);
		if (!consumed.allowed) continue;
		return {
			mode: "passive",
			scope,
			targetId,
			kind: candidate.kind,
			id: candidate.id,
			...candidate.kind === "msg" ? { msgId: candidate.id } : { eventId: candidate.id },
			msgSeq: consumed.msgSeq
		};
	}
	return {
		mode: "proactive",
		scope,
		targetId
	};
}
// src/channel/qq/driver.ts
const OWN_MESSAGE_ID_LIMIT$1 = 256;
const TOKEN_TIMEOUT_MS = 1e4;
const CONNECT_READY_TIMEOUT_MS = 3e4;
const DEFAULT_TOKEN_BASE_URL = "https://bots.qq.com";
const QQ_CAPABILITIES = [
	"text",
	"mention",
	"quote",
	"inline_keyboard",
	"image_attachment",
	"file_attachment",
	"qr_bind"
];
const QQ_GONE_CODES = /* @__PURE__ */ new Set([
	304003,
	304004,
	40034101,
	40034102
]);
const msgIdCache = new MsgIdCache();
const replyLimiter = new ReplyLimiter();
const ownMessageIds = /* @__PURE__ */ new Set();
const refStore = new MemoryRefIndexStore(500);
function addOwnMessageId(id) {
	const trimmed = id?.trim();
	if (!trimmed || ownMessageIds.has(trimmed)) return;
	ownMessageIds.add(trimmed);
	while (ownMessageIds.size > OWN_MESSAGE_ID_LIMIT$1) {
		const oldest = ownMessageIds.keys().next().value;
		if (oldest === void 0) break;
		ownMessageIds.delete(oldest);
	}
}
let activeRuntime = null;
function resolveBaseUrls(credentials) {
	const customDomain = credentials.domain?.trim().replace(/\/+$/, "");
	const envBaseUrl = process.env.QQBOT_BASE_URL?.trim().replace(/\/+$/, "");
	const envTokenBaseUrl = process.env.QQBOT_TOKEN_BASE_URL?.trim().replace(/\/+$/, "");
	const baseUrl = customDomain || envBaseUrl || void 0;
	const tokenBaseUrl = envTokenBaseUrl || DEFAULT_TOKEN_BASE_URL;
	return {
		...baseUrl ? { baseUrl } : {},
		tokenBaseUrl
	};
}
function createBotInstance(credentials) {
	const appId = credentials.appId.trim();
	const appSecret = credentials.appSecret.trim();
	const { baseUrl, tokenBaseUrl } = resolveBaseUrls(credentials);
	return new QQBot({
		appId,
		appSecret,
		transport: "websocket",
		tokenPrefetch: "sync",
		markdownSupport: false,
		...baseUrl ? { baseUrl } : {},
		tokenBaseUrl
	});
}
function getBotForSend(credentials) {
	const appId = credentials.appId.trim();
	const appSecret = credentials.appSecret.trim();
	const domain = credentials.domain?.trim() ?? "";
	if (activeRuntime && activeRuntime.appId === appId && activeRuntime.appSecret === appSecret && activeRuntime.domain === domain) return activeRuntime.bot;
	return createBotInstance(credentials);
}
function isQqGoneError(error) {
	const target = error instanceof ChannelError && error.cause !== void 0 ? error.cause : error;
	if (target instanceof ApiError) {
		if (target.httpStatus === 404) return true;
		if (target.bizCode !== void 0 && QQ_GONE_CODES.has(target.bizCode)) return true;
	}
	const message = target instanceof Error ? target.message.toLowerCase() : String(target).toLowerCase();
	return message.includes("robot not in group") || message.includes("not in group") || message.includes("机器人不在群") || message.includes("群不存在");
}
function shouldFallbackApprovalToText(error) {
	if (isQqGoneError(error)) return false;
	if (error instanceof ApiError) {
		if (error.httpStatus === 0 || error.httpStatus === 401 || error.httpStatus === 429 || error.httpStatus >= 502) return false;
		return true;
	}
	const message = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
	return message.includes("markdown") || message.includes("keyboard") || message.includes("template") || message.includes("permission") || message.includes("msg_type");
}
function recordOutboundMessage(res, appId, content) {
	const result = normalizeQqOutboundResult(res);
	const timestamp = typeof res.timestamp === "number" ? (/* @__PURE__ */ new Date(res.timestamp * 1e3)).toISOString() : typeof res.timestamp === "string" && res.timestamp ? res.timestamp : (/* @__PURE__ */ new Date()).toISOString();
	for (const id of [result.remoteId, ...result.remoteIdAliases ?? []]) {
		if (!id) continue;
		addOwnMessageId(id);
		refStore.set(id, {
			messageId: result.remoteId,
			senderId: appId,
			senderName: "QQ Bot",
			content: content.slice(0, 200),
			timestamp,
			isBot: true
		});
	}
	return result;
}
function toSdkReplyTarget(resolved) {
	if (resolved.mode === "passive") return {
		target: {
			scope: resolved.scope,
			targetId: resolved.targetId,
			...resolved.msgId ? { msgId: resolved.msgId } : {},
			...resolved.eventId ? { eventId: resolved.eventId } : {}
		},
		extra: { msg_seq: resolved.msgSeq }
	};
	return { target: {
		scope: resolved.scope,
		targetId: resolved.targetId
	} };
}
async function sendWithBotInner(bot, appId, request, signal) {
	signal?.throwIfAborted();
	const qqScope = request.scope === "direct" ? "c2c" : "group";
	const resolved = resolveReplyTarget({
		scope: qqScope,
		targetId: request.chatId,
		explicitMsgId: request.replyToMessageId,
		cache: msgIdCache,
		limiter: replyLimiter
	});
	const { target, extra } = toSdkReplyTarget(resolved);
	if (request.kind === "approval" && request.approval) {
		const markdownContent = formatQqApprovalMarkdown(request.approval, request.rawMessage || request.text);
		const keyboard = buildQqApprovalKeyboard(request.approval);
		try {
			return recordOutboundMessage(await bot.send({
				target,
				msgType: MsgType.MARKDOWN,
				markdown: { content: markdownContent },
				keyboard,
				...extra ? { extra } : {}
			}), appId, markdownContent);
		} catch (error) {
			signal?.throwIfAborted();
			if (!shouldFallbackApprovalToText(error)) throw error;
			const fallbackText = formatQqApprovalFallbackText(request.approval, request.rawMessage || request.text);
			const retry = toSdkReplyTarget(resolveReplyTarget({
				scope: qqScope,
				targetId: request.chatId,
				explicitMsgId: resolved.mode === "passive" && resolved.kind === "msg" ? resolved.id : request.replyToMessageId,
				cache: msgIdCache,
				limiter: replyLimiter
			}));
			return {
				...recordOutboundMessage(await bot.send({
					target: retry.target,
					msgType: MsgType.TEXT,
					content: fallbackText,
					...retry.extra ? { extra: retry.extra } : {}
				}), appId, fallbackText),
				usedFallback: true
			};
		}
	}
	const content = sanitizeQqPlainText(request.text);
	return recordOutboundMessage(await bot.send({
		target,
		msgType: MsgType.TEXT,
		content,
		...extra ? { extra } : {}
	}), appId, content);
}
/** 平台拒绝要保留原码和原话：分类只决定重试策略，具体原因留给收件箱和概览页。 */
function qqSendFailure(error) {
	const status = error.httpStatus;
	const code = status === 401 ? "not_logged_in" : status === 429 ? "rate_limited" : status === 403 ? "forbidden" : status === 404 ? "not_found" : typeof status === "number" && status >= 400 && status < 500 ? "remote_rejected" : "transport_unknown";
	const platformCode = (error.bizCode !== void 0 && error.bizCode !== null ? String(error.bizCode) : void 0) ?? (typeof status === "number" && status > 0 ? `http_${status}` : void 0);
	const text = error.message ? sanitizePlatformText(error.message) : void 0;
	return new ChannelError(code, void 0, void 0, void 0, {
		...platformCode ? { code: platformCode } : {},
		...text ? { text } : {}
	}, error);
}
async function sendWithBot(bot, appId, request, signal) {
	try {
		return await sendWithBotInner(bot, appId, request, signal);
	} catch (error) {
		if (error instanceof ApiError) throw qqSendFailure(error);
		throw error;
	}
}
function readReadyBotName(data) {
	if (!data || typeof data !== "object") return void 0;
	const user = data.user;
	if (!user || typeof user !== "object") return void 0;
	const username = user.username;
	return typeof username === "string" && username.trim() ? username.trim() : void 0;
}
const qqDriver = {
	id: "qq",
	name: "QQ",
	capabilities: QQ_CAPABILITIES,
	async probe(credentials, signal) {
		const appId = credentials.appId?.trim();
		const appSecret = credentials.appSecret?.trim();
		if (!appId || !appSecret) throw new Error("QQ Bot AppID and AppSecret are required");
		const { tokenBaseUrl } = resolveBaseUrls(credentials);
		const timeoutSignal = AbortSignal.timeout(TOKEN_TIMEOUT_MS);
		const combinedSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;
		const response = await fetch(`${tokenBaseUrl}/app/getAppAccessToken`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				appId,
				clientSecret: appSecret
			}),
			signal: combinedSignal
		});
		const rawText = await response.text();
		if (!response.ok) throw new Error(`QQ Bot token request failed (HTTP ${response.status})${rawText ? `: ${rawText.slice(0, 200)}` : ""}`);
		let parsed;
		try {
			parsed = JSON.parse(rawText);
		} catch {
			throw new Error("QQ Bot token endpoint returned invalid JSON");
		}
		if (!parsed.access_token) throw new Error(`Invalid QQ Bot credentials${parsed.message ? `: ${parsed.message}` : ""}`);
		return {
			botId: appId,
			botName: "QQ Bot"
		};
	},
	async connect(credentials, hooks, signal) {
		signal?.throwIfAborted();
		const appId = credentials.appId.trim();
		const appSecret = credentials.appSecret.trim();
		if (!appId || !appSecret) throw new Error("QQ Bot AppID and AppSecret are required");
		const bot = createBotInstance(credentials);
		const lifecycleController = new AbortController();
		let stopped = false;
		let statusState = {
			status: "connecting",
			botId: appId,
			botName: "QQ Bot",
			lastError: null
		};
		const emitStatus = (patch) => {
			statusState = {
				...statusState,
				...patch
			};
			hooks.onStatusChange({ ...statusState });
		};
		bot.use(errorHandler({ format: () => "" }));
		bot.use(messageFilter({ skipSelfEcho: true }));
		bot.use(contentSanitizer({ parseFaceTags: true }));
		bot.use(quoteRef({
			store: refStore,
			maxSize: 500,
			preferMsgElements: true
		}));
		bot.on("message", async (mCtx) => {
			const msgId = mCtx.replyTarget.msgId ?? mCtx.message.messageId;
			if (msgId && mCtx.replyTarget.targetId) msgIdCache.recordMessage(mCtx.replyTarget.scope, mCtx.replyTarget.targetId, msgId);
			const normalized = normalizeQqMessage(mCtx, {
				ownMessageIds,
				refStore,
				botAppId: appId
			});
			if (!normalized) return;
			await hooks.onMessage(normalized);
		});
		bot.on("interaction", async (iCtx, event) => {
			const qqScope = event.scene === "group" || Boolean(event.group_openid) ? "group" : "c2c";
			const targetId = qqScope === "group" ? event.group_openid ?? event.user_openid : event.user_openid;
			const passiveEventId = iCtx.eventId || `INTERACTION_CREATE:${event.id}`;
			if (targetId && passiveEventId) msgIdCache.recordEvent(qqScope, targetId, passiveEventId);
			const action = parseQqInteractionAction(event);
			if (!action) {
				await bot.acknowledgeInteraction(event.id, 3).catch(() => void 0);
				return;
			}
			try {
				const result = await hooks.onInteraction(action);
				await bot.acknowledgeInteraction(event.id, result.ok ? 0 : 3).catch(() => void 0);
			} catch {
				await bot.acknowledgeInteraction(event.id, 3).catch(() => void 0);
			}
		});
		let resolveReady = null;
		let rejectReady = null;
		const readyPromise = new Promise((resolve, reject) => {
			resolveReady = resolve;
			rejectReady = reject;
		});
		bot.on("ready", (data) => {
			if (stopped) return;
			const readyName = readReadyBotName(data);
			emitStatus({
				status: "connected",
				botId: appId,
				botName: readyName ?? statusState.botName ?? "QQ Bot",
				lastConnectedAt: (/* @__PURE__ */ new Date()).toISOString(),
				lastError: null
			});
			resolveReady?.();
			resolveReady = null;
			rejectReady = null;
		});
		bot.on("resumed", () => {
			if (stopped) return;
			emitStatus({
				status: "connected",
				lastConnectedAt: (/* @__PURE__ */ new Date()).toISOString(),
				lastError: null
			});
			resolveReady?.();
			resolveReady = null;
			rejectReady = null;
		});
		bot.on("disconnected", (event) => {
			if (stopped) return;
			const detail = event.reason || `Gateway closed (${event.code})`;
			emitStatus({
				status: event.willReconnect ? "connecting" : "error",
				lastError: detail
			});
		});
		bot.on("error", (err) => {
			if (stopped) return;
			statusState = {
				...statusState,
				lastError: err.message
			};
			if (statusState.status !== "connected") hooks.onStatusChange({ ...statusState });
		});
		const onExternalAbort = () => {
			lifecycleController.abort(signal?.reason);
			rejectReady?.(signal?.reason instanceof Error ? signal.reason : /* @__PURE__ */ new Error("QQ Bot connection aborted"));
			resolveReady = null;
			rejectReady = null;
		};
		signal?.addEventListener("abort", onExternalAbort, { once: true });
		const runPromise = bot.start(lifecycleController.signal);
		runPromise.catch((error) => {
			if (stopped) return;
			const err = error instanceof Error ? error : new Error(String(error));
			if (rejectReady) {
				rejectReady(err);
				resolveReady = null;
				rejectReady = null;
				return;
			}
			emitStatus({
				status: "error",
				lastError: err.message
			});
		});
		const stopBot = async () => {
			if (stopped) return;
			stopped = true;
			signal?.removeEventListener("abort", onExternalAbort);
			if (activeRuntime?.bot === bot) activeRuntime = null;
			lifecycleController.abort();
			bot.stop();
			await runPromise.catch(() => void 0);
			emitStatus({ status: "disconnected" });
		};
		let readyTimer;
		try {
			await Promise.race([readyPromise, new Promise((_, reject) => {
				readyTimer = setTimeout(() => {
					reject(new Error(statusState.lastError || "QQ Bot WebSocket gateway connection timed out"));
				}, CONNECT_READY_TIMEOUT_MS);
			})]);
		} catch (error) {
			await stopBot();
			throw error;
		} finally {
			if (readyTimer !== void 0) clearTimeout(readyTimer);
		}
		activeRuntime = {
			appId,
			appSecret,
			domain: credentials.domain?.trim() ?? "",
			bot
		};
		return {
			stop: stopBot,
			status: () => ({ ...statusState }),
			send: (request, sendSignal) => sendWithBot(bot, appId, request, sendSignal)
		};
	},
	async send(request, credentials, signal) {
		const appId = credentials.appId.trim();
		return sendWithBot(getBotForSend(credentials), appId, request, signal);
	},
	isGoneError: isQqGoneError,
	resolveThreadRef(message) {
		return {
			refId: message.scope === "direct" ? `c2c:${message.senderId}` : `group:${message.chatId}`,
			...message.chatTitle ? { title: message.chatTitle } : {},
			...message.url ? { url: message.url } : {}
		};
	}
};
// src/channel/qq/qr-bind.ts
async function renderQrSvgDataUrl(url) {
	const trimmed = url.trim();
	if (!trimmed) throw new Error("QR URL must not be empty");
	const svg = await toString(trimmed, {
		type: "svg",
		margin: 1,
		width: 240
	});
	if (typeof svg !== "string" || !svg.trimStart().startsWith("<svg")) throw new Error("Failed to render QR SVG");
	return `data:image/svg+xml;base64,${Buffer.from(svg, "utf8").toString("base64")}`;
}
function startQqQrBind(callbacks, signal) {
	const controller = new AbortController();
	let cancelled = false;
	let qrSeq = 0;
	const cancel = () => {
		if (cancelled) return;
		cancelled = true;
		controller.abort();
	};
	if (signal?.aborted) {
		cancelled = true;
		return cancel;
	}
	const onExternalAbort = () => {
		cancel();
	};
	signal?.addEventListener("abort", onExternalAbort, { once: true });
	const disposeConnector = startQrConnect({
		onQrDisplayed: (qrUrl) => {
			if (cancelled) return;
			const seq = ++qrSeq;
			renderQrSvgDataUrl(qrUrl).then((qrCodeDataUrl) => {
				if (cancelled || seq !== qrSeq) return;
				callbacks.onQr({
					qrUrl,
					qrCodeDataUrl
				});
			}).catch((error) => {
				if (cancelled || seq !== qrSeq) return;
				callbacks.onFailure(error instanceof Error ? error : new Error(String(error)));
			});
		},
		onQrExpired: () => {
			if (cancelled) return;
			callbacks.onExpired();
		},
		onSuccess: (list) => {
			signal?.removeEventListener("abort", onExternalAbort);
			if (cancelled) return;
			const cred = list[0];
			if (!cred?.appId || !cred?.appSecret) {
				callbacks.onFailure(/* @__PURE__ */ new Error("QQ QR bind returned empty credentials"));
				return;
			}
			callbacks.onSuccess({
				appId: cred.appId,
				appSecret: cred.appSecret,
				...cred.userOpenid ? { userOpenid: cred.userOpenid } : {}
			});
		},
		onFailure: (error) => {
			signal?.removeEventListener("abort", onExternalAbort);
			if (cancelled) return;
			callbacks.onFailure(error instanceof Error ? error : new Error(String(error)));
		}
	}, {
		displayQrCodeToConsole: false,
		signal: controller.signal,
		source: "dsh-supermesh"
	});
	return () => {
		signal?.removeEventListener("abort", onExternalAbort);
		cancel();
		disposeConnector();
	};
}
// src/channel/wechat/normalize.ts
function nonEmpty(value) {
	if (typeof value !== "string") return void 0;
	return value.trim() || void 0;
}
function encodeWechatMediaKey(descriptor) {
	return JSON.stringify(descriptor);
}
function decodeWechatMediaKey(fileKey) {
	const trimmed = nonEmpty(fileKey);
	if (!trimmed) return null;
	try {
		const parsed = JSON.parse(trimmed);
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
		const obj = parsed;
		const media = obj.media;
		if (!media || typeof media !== "object" || Array.isArray(media)) return null;
		const mediaObj = media;
		const encryptQueryParam = typeof mediaObj.encrypt_query_param === "string" ? mediaObj.encrypt_query_param : "";
		const aesKey = typeof mediaObj.aes_key === "string" ? mediaObj.aes_key : "";
		const fullUrl = typeof mediaObj.full_url === "string" ? mediaObj.full_url : void 0;
		if (!encryptQueryParam && !fullUrl) return null;
		const aeskey = typeof obj.aeskey === "string" && obj.aeskey.trim() ? obj.aeskey.trim() : void 0;
		return {
			media: {
				encrypt_query_param: encryptQueryParam,
				aes_key: aesKey,
				...mediaObj.encrypt_type === 0 || mediaObj.encrypt_type === 1 ? { encrypt_type: mediaObj.encrypt_type } : {},
				...fullUrl ? { full_url: fullUrl } : {}
			},
			...aeskey ? { aeskey } : {}
		};
	} catch {
		return null;
	}
}
function formatQuoteBlock(quoteText) {
	const lines = quoteText.split(/\r?\n/).map((line) => line.trimEnd());
	while (lines.length > 0 && !lines[0].trim()) lines.shift();
	while (lines.length > 0 && !lines.at(-1).trim()) lines.pop();
	if (lines.length === 0) return "";
	return lines.map((line) => `> ${line}`).join("\n");
}
function resolveQuoteDetails(items, quoted) {
	const wireRef = items.find((item) => item.ref_msg)?.ref_msg;
	const replyToMessageId = nonEmpty(quoted?.messageId) ?? nonEmpty(wireRef?.svr_id) ?? nonEmpty(wireRef?.message_item?.msg_id);
	const quotedBody = nonEmpty(quoted?.text) ?? nonEmpty(wireRef?.message_item?.text_item?.text) ?? nonEmpty(wireRef?.message_item?.voice_item?.text) ?? (wireRef?.message_item?.file_item?.file_name ? `[文件: ${wireRef.message_item.file_item.file_name}]` : void 0) ?? (wireRef?.message_item?.type === MessageItemType.IMAGE ? "[图片]" : void 0) ?? (wireRef?.message_item?.type === MessageItemType.VIDEO ? "[视频]" : void 0);
	const title = nonEmpty(quoted?.title) ?? nonEmpty(wireRef?.title);
	let quoteText = quotedBody;
	if (title && quoteText && title !== quoteText) quoteText = `${title}: ${quoteText}`;
	else if (!quoteText && title) quoteText = title;
	return {
		...quoteText ? { quoteText } : {},
		...replyToMessageId ? { replyToMessageId } : {}
	};
}
function extractBodyAndAttachments(items, messageId) {
	const textParts = [];
	const attachments = [];
	for (const item of items) {
		if (item.type === MessageItemType.TEXT || item.text_item) {
			const text = nonEmpty(item.text_item?.text);
			if (text) textParts.push(text);
		}
		if (item.type === MessageItemType.IMAGE || item.image_item) {
			const img = item.image_item;
			const media = img?.media;
			const url = nonEmpty(img?.url);
			const fileKey = media ? encodeWechatMediaKey({
				media,
				...img?.aeskey ? { aeskey: img.aeskey } : {}
			}) : void 0;
			if (fileKey || url) {
				const sizeNum = img?.hd_size ?? img?.mid_size;
				const parsedSize = typeof sizeNum === "number" ? sizeNum : typeof sizeNum === "string" && /^\d+$/.test(sizeNum) ? Number(sizeNum) : void 0;
				attachments.push({
					kind: "image",
					messageId,
					...fileKey ? { fileKey } : {},
					...url ? { url } : {},
					...parsedSize !== void 0 && Number.isFinite(parsedSize) && parsedSize >= 0 ? { size: parsedSize } : {}
				});
			}
		}
		if (item.type === MessageItemType.VOICE || item.voice_item) {
			const voice = item.voice_item;
			const transcript = nonEmpty(voice?.text);
			textParts.push(transcript ?? "[语音消息]");
			if (voice?.media) attachments.push({
				kind: "audio",
				messageId,
				fileKey: encodeWechatMediaKey({ media: voice.media })
			});
		}
		if (item.type === MessageItemType.FILE || item.file_item) {
			const file = item.file_item;
			const fileName = nonEmpty(file?.file_name);
			textParts.push(fileName ? `[文件: ${fileName}]` : "[文件]");
			if (file?.media) {
				const parsedSize = file.len && /^\d+$/.test(file.len) ? Number(file.len) : void 0;
				attachments.push({
					kind: "file",
					messageId,
					fileKey: encodeWechatMediaKey({ media: file.media }),
					...fileName ? { fileName } : {},
					...parsedSize !== void 0 && Number.isFinite(parsedSize) && parsedSize >= 0 ? { size: parsedSize } : {}
				});
			}
		}
		if (item.type === MessageItemType.VIDEO || item.video_item) {
			const video = item.video_item;
			textParts.push("[视频]");
			if (video?.media) {
				const parsedSize = typeof video.video_size === "number" ? video.video_size : typeof video.video_size === "string" && /^\d+$/.test(video.video_size) ? Number(video.video_size) : void 0;
				attachments.push({
					kind: "video",
					messageId,
					fileKey: encodeWechatMediaKey({ media: video.media }),
					...parsedSize !== void 0 && Number.isFinite(parsedSize) && parsedSize >= 0 ? { size: parsedSize } : {}
				});
			}
		}
	}
	return {
		textParts,
		attachments
	};
}
function resolveMessageId(wire, fallbackMessageId) {
	const fromIncoming = nonEmpty(fallbackMessageId);
	if (fromIncoming) return fromIncoming;
	const fromWire = nonEmpty(wire.message_id);
	if (fromWire) return fromWire;
	const fromClient = nonEmpty(wire.client_id);
	if (fromClient) return fromClient;
	if (typeof wire.seq === "number" && Number.isFinite(wire.seq)) return `seq:${wire.seq}`;
	return `wechat:${wire.from_user_id}:${wire.create_time_ms || 0}`;
}
function normalizeWireCore(wire, quoted, explicitMessageId, opts) {
	if (wire.message_type !== MessageType.USER) return null;
	const senderId = nonEmpty(wire.from_user_id);
	if (!senderId) return null;
	const messageId = resolveMessageId(wire, explicitMessageId);
	const isSelf = Boolean(opts?.ownMessageIds && opts.ownMessageIds.has(messageId) || opts?.botAccountId && senderId === opts.botAccountId);
	const items = Array.isArray(wire.item_list) ? wire.item_list : [];
	const { textParts, attachments } = extractBodyAndAttachments(items, messageId);
	const quote = resolveQuoteDetails(items, quoted);
	const quoteBlock = quote.quoteText ? formatQuoteBlock(quote.quoteText) : "";
	const body = textParts.join("\n").trim();
	const text = quoteBlock && body ? `${quoteBlock}\n${body}` : body || quoteBlock;
	const createdAt = Number.isFinite(wire.create_time_ms) && wire.create_time_ms > 0 ? new Date(wire.create_time_ms).toISOString() : (/* @__PURE__ */ new Date()).toISOString();
	return {
		messageId,
		scope: "direct",
		chatId: senderId,
		senderId,
		senderName: senderId,
		isBot: false,
		...isSelf ? { isSelf: true } : {},
		mentionedBot: true,
		text,
		...attachments.length > 0 ? { attachments } : {},
		...quote.replyToMessageId ? { replyToMessageId: quote.replyToMessageId } : {},
		refId: `dm:${senderId}`,
		createdAt,
		raw: wire
	};
}
function normalizeWechatMessage(incoming, opts) {
	return normalizeWireCore(incoming.raw, incoming.quotedMessage, incoming.messageId, opts);
}
const STATE_FILE_NAME = "state.json";
function defaultState() {
	return {
		cursor: "",
		contextTokens: {},
		typingTickets: {},
		deliveredMessageIds: []
	};
}
function parsePersistedState(raw) {
	const parsed = JSON.parse(raw);
	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new TypeError("invalid_wechat_state");
	const src = parsed;
	const cursor = typeof src.cursor === "string" ? src.cursor : "";
	const accountId = typeof src.accountId === "string" && src.accountId.trim() ? src.accountId.trim() : void 0;
	const contextTokens = {};
	if (src.contextTokens && typeof src.contextTokens === "object" && !Array.isArray(src.contextTokens)) for (const [userId, value] of Object.entries(src.contextTokens)) {
		if (!userId.trim() || !value || typeof value !== "object" || Array.isArray(value)) continue;
		const item = value;
		if (typeof item.token === "string" && item.token.trim() && typeof item.updatedAtMs === "number" && Number.isFinite(item.updatedAtMs)) contextTokens[userId] = {
			token: item.token,
			updatedAtMs: item.updatedAtMs
		};
	}
	const typingTickets = {};
	if (src.typingTickets && typeof src.typingTickets === "object" && !Array.isArray(src.typingTickets)) {
		for (const [userId, value] of Object.entries(src.typingTickets)) if (userId.trim() && typeof value === "string" && value.trim()) typingTickets[userId] = value;
	}
	const deliveredMessageIds = [];
	const seen = /* @__PURE__ */ new Set();
	if (Array.isArray(src.deliveredMessageIds)) {
		for (const item of src.deliveredMessageIds) if (typeof item === "string" && item.trim() && !seen.has(item)) {
			seen.add(item);
			deliveredMessageIds.push(item);
		}
	}
	return {
		...accountId ? { accountId } : {},
		cursor,
		contextTokens,
		typingTickets,
		deliveredMessageIds
	};
}
var WechatStateStore = class {
	stateDir;
	filePath;
	now;
	deliveredLimit;
	contextTokenTtlMs;
	state = defaultState();
	deliveredSet = /* @__PURE__ */ new Set();
	loaded = false;
	loading = null;
	writeQueue = Promise.resolve();
	constructor(options) {
		this.stateDir = options?.stateDir ?? join(DSH_PLUGIN_HOME, "wechat");
		this.filePath = join(this.stateDir, STATE_FILE_NAME);
		this.now = options?.now ?? (() => Date.now());
		this.deliveredLimit = options?.deliveredLimit ?? 512;
		this.contextTokenTtlMs = options?.contextTokenTtlMs ?? 864e5;
	}
	async load() {
		if (this.loaded) return;
		if (this.loading) return this.loading;
		this.loading = (async () => {
			let raw;
			try {
				raw = await readFile(this.filePath, "utf8");
			} catch (error) {
				if (error.code === "ENOENT") {
					this.state = defaultState();
					this.deliveredSet = /* @__PURE__ */ new Set();
					this.loaded = true;
					return;
				}
				throw error;
			}
			this.state = parsePersistedState(raw);
			if (this.state.deliveredMessageIds.length > this.deliveredLimit) this.state.deliveredMessageIds = this.state.deliveredMessageIds.slice(-this.deliveredLimit);
			this.deliveredSet = new Set(this.state.deliveredMessageIds);
			this.loaded = true;
		})().finally(() => {
			this.loading = null;
		});
		return this.loading;
	}
	async flush() {
		await this.writeQueue;
	}
	persist() {
		const snapshot = JSON.stringify(this.state, null, 2);
		const run = this.writeQueue.then(async () => {
			await mkdir(this.stateDir, {
				recursive: true,
				mode: 448
			});
			const tempPath = join(this.stateDir, `.tmp-${randomUUID()}-${STATE_FILE_NAME}`);
			try {
				await writeFile(tempPath, snapshot, {
					encoding: "utf8",
					mode: 384
				});
				await rename(tempPath, this.filePath);
			} catch (error) {
				await rm(tempPath, { force: true }).catch(() => void 0);
				throw error;
			}
		});
		this.writeQueue = run.then(() => void 0, () => void 0);
		return run;
	}
	getAccountId() {
		return this.state.accountId;
	}
	async prepareForAccount(accountId) {
		await this.load();
		const normalized = accountId.trim();
		if (!normalized) return;
		if (this.state.accountId && this.state.accountId !== normalized) {
			this.state.cursor = "";
			this.state.contextTokens = {};
			this.state.typingTickets = {};
		}
		this.state.accountId = normalized;
		await this.persist();
	}
	getCursor() {
		return this.state.cursor;
	}
	async advanceCursor(nextCursor) {
		await this.load();
		if (!nextCursor || nextCursor === this.state.cursor) return;
		this.state.cursor = nextCursor;
		await this.persist();
	}
	async resetCursor() {
		await this.load();
		if (!this.state.cursor) return;
		this.state.cursor = "";
		await this.persist();
	}
	async setContextToken(userId, token, atMs = this.now()) {
		await this.load();
		const trimmedUser = userId.trim();
		const trimmedToken = token.trim();
		if (!trimmedUser || !trimmedToken) return;
		this.state.contextTokens[trimmedUser] = {
			token: trimmedToken,
			updatedAtMs: atMs
		};
		await this.persist();
	}
	getContextToken(userId, nowMs = this.now()) {
		const trimmedUser = userId.trim();
		if (!trimmedUser) return void 0;
		const entry = this.state.contextTokens[trimmedUser];
		if (!entry) return void 0;
		if (nowMs - entry.updatedAtMs >= this.contextTokenTtlMs) return void 0;
		return entry.token;
	}
	getContextTokenEntry(userId) {
		const entry = this.state.contextTokens[userId.trim()];
		return entry ? { ...entry } : void 0;
	}
	async pruneExpiredContextTokens(nowMs = this.now()) {
		await this.load();
		const expired = [];
		for (const [userId, entry] of Object.entries(this.state.contextTokens)) if (nowMs - entry.updatedAtMs >= this.contextTokenTtlMs) {
			delete this.state.contextTokens[userId];
			expired.push(userId);
		}
		if (expired.length > 0) await this.persist();
		return expired;
	}
	getActiveContextTokens(nowMs = this.now()) {
		const active = {};
		for (const [userId, entry] of Object.entries(this.state.contextTokens)) if (nowMs - entry.updatedAtMs < this.contextTokenTtlMs) active[userId] = entry.token;
		return active;
	}
	hasDelivered(messageId) {
		const trimmed = messageId.trim();
		return trimmed ? this.deliveredSet.has(trimmed) : false;
	}
	async markDelivered(messageId) {
		await this.load();
		const trimmed = messageId.trim();
		if (!trimmed || this.deliveredSet.has(trimmed)) return false;
		this.deliveredSet.add(trimmed);
		this.state.deliveredMessageIds.push(trimmed);
		while (this.state.deliveredMessageIds.length > this.deliveredLimit) {
			const oldest = this.state.deliveredMessageIds.shift();
			if (oldest !== void 0) this.deliveredSet.delete(oldest);
		}
		await this.persist();
		return true;
	}
	async resetForRelogin() {
		await this.load();
		this.state.cursor = "";
		this.state.typingTickets = {};
		await this.persist();
	}
	async clearSessionData() {
		await this.load();
		this.state = {
			cursor: "",
			contextTokens: {},
			typingTickets: {},
			deliveredMessageIds: [...this.state.deliveredMessageIds]
		};
		await this.persist();
	}
	createSdkStorage(initialCredentials) {
		let memoryCredentials = initialCredentials ? { ...initialCredentials } : void 0;
		const extras = /* @__PURE__ */ new Map();
		return {
			get: async (key) => {
				await this.load();
				if (key === "credentials") return memoryCredentials;
				if (key === "cursor") return this.state.cursor || void 0;
				if (key === "context_tokens") return this.getActiveContextTokens();
				if (key === "typing_tickets") return { ...this.state.typingTickets };
				return extras.get(key);
			},
			set: async (key, value) => {
				await this.load();
				if (key === "credentials") {
					memoryCredentials = value;
					return;
				}
				if (key === "cursor") {
					if (typeof value === "string") await this.advanceCursor(value);
					return;
				}
				if (key === "context_tokens") {
					if (value && typeof value === "object" && !Array.isArray(value)) {
						const nowMs = this.now();
						for (const [userId, token] of Object.entries(value)) {
							if (typeof token !== "string" || !token.trim()) continue;
							const existing = this.state.contextTokens[userId];
							if (existing && existing.token === token) continue;
							this.state.contextTokens[userId] = {
								token,
								updatedAtMs: nowMs
							};
						}
						await this.persist();
					}
					return;
				}
				if (key === "typing_tickets") {
					if (value && typeof value === "object" && !Array.isArray(value)) {
						const nextTickets = {};
						for (const [userId, ticket] of Object.entries(value)) if (userId.trim() && typeof ticket === "string" && ticket.trim()) nextTickets[userId] = ticket;
						this.state.typingTickets = nextTickets;
						await this.persist();
					}
					return;
				}
				extras.set(key, value);
			},
			delete: async (key) => {
				await this.load();
				if (key === "credentials") {
					memoryCredentials = void 0;
					return;
				}
				if (key === "cursor") {
					await this.resetCursor();
					return;
				}
				if (key === "context_tokens") {
					if (Object.keys(this.state.contextTokens).length > 0) {
						this.state.contextTokens = {};
						await this.persist();
					}
					return;
				}
				if (key === "typing_tickets") {
					if (Object.keys(this.state.typingTickets).length > 0) {
						this.state.typingTickets = {};
						await this.persist();
					}
					return;
				}
				extras.delete(key);
			},
			has: async (key) => {
				await this.load();
				if (key === "credentials") return memoryCredentials !== void 0;
				if (key === "cursor") return Boolean(this.state.cursor);
				if (key === "context_tokens") return Object.keys(this.getActiveContextTokens()).length > 0;
				if (key === "typing_tickets") return Object.keys(this.state.typingTickets).length > 0;
				return extras.has(key);
			},
			clear: async () => {
				memoryCredentials = void 0;
				extras.clear();
				await this.resetForRelogin();
			}
		};
	}
};
// src/channel/wechat/driver.ts
const DEFAULT_ILINK_BASE_URL = "https://ilinkai.weixin.qq.com";
const OWN_MESSAGE_ID_LIMIT = 256;
const WECHAT_CAPABILITIES = [
	"text",
	"quote",
	"image_attachment",
	"file_attachment",
	"qr_bind",
	"private_only"
];
function resolveBaseUrl(credentials) {
	return credentials.domain?.trim().replace(/\/+$/, "") || DEFAULT_ILINK_BASE_URL;
}
function toSdkCredentials(credentials) {
	const accountId = credentials.appId.trim();
	return {
		accountId,
		token: credentials.appSecret.trim(),
		baseUrl: resolveBaseUrl(credentials),
		userId: accountId,
		savedAt: (/* @__PURE__ */ new Date()).toISOString()
	};
}
function formatOutboundText(request) {
	if (request.kind === "approval" && request.approval) return `${request.approval.title ? `建单确认：${request.approval.title}` : "建单确认"}${request.approval.summary ? `\n${request.approval.summary}` : ""}\n${request.text}\n（直接回复「允许」或「忽略」）`;
	return request.text;
}
function formatWechatSendError(error) {
	if (error instanceof NoContextError) return /* @__PURE__ */ new Error(`wechat_context_token_missing: 缺少用户 ${error.userId} 的会话上下文，请先在微信向机器人发一条消息`);
	if (error instanceof ApiError$1) {
		if (error.isSessionExpired) return /* @__PURE__ */ new Error("wechat_session_expired: 微信登录态已过期（ret=-14），请重新扫码登录");
		if (error.isSendRejected) return /* @__PURE__ */ new Error("wechat_send_rejected: 微信拒绝发送（ret=-2），可能超过 24 小时回复窗口或触发主动发送频率限制，请先在微信发一条消息");
	}
	return error instanceof Error ? error : new Error(String(error));
}
function isWechatSessionExpiredError(error) {
	if (error instanceof ApiError$1 && error.isSessionExpired) return true;
	const message = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
	return message.includes("wechat_session_expired") || message.includes("ret=-14") || message.includes("errcode=-14");
}
function isWechatGoneError(_error) {
	return false;
}
function createWechatDriver(options) {
	const stateStore = new WechatStateStore({
		stateDir: options?.stateDir,
		now: options?.now,
		contextTokenTtlMs: options?.contextTokenTtlMs
	});
	const logger = createLogger({ level: "silent" });
	const downloader = new MediaDownloader(void 0, logger, options?.fetch);
	const ownMessageIds = /* @__PURE__ */ new Set();
	let activeRuntime = null;
	function addOwnMessageId(id) {
		const trimmed = id?.trim();
		if (!trimmed || ownMessageIds.has(trimmed)) return;
		ownMessageIds.add(trimmed);
		while (ownMessageIds.size > OWN_MESSAGE_ID_LIMIT) {
			const oldest = ownMessageIds.keys().next().value;
			if (oldest === void 0) break;
			ownMessageIds.delete(oldest);
		}
	}
	async function createAuthenticatedBot(credentials, signal) {
		await stateStore.load();
		const sdkCreds = toSdkCredentials(credentials);
		const bot = new WeChatBot({
			storage: stateStore.createSdkStorage(sdkCreds),
			autoRelogin: false,
			logLevel: "silent",
			baseUrl: sdkCreds.baseUrl,
			botAgent: "dsh-supermesh/1.0",
			...signal ? { signal } : {},
			...options?.fetch ? { fetch: options.fetch } : {}
		});
		await bot.login();
		return bot;
	}
	async function resolveBotForSend(credentials, signal) {
		const accountId = credentials.appId.trim();
		const token = credentials.appSecret.trim();
		const baseUrl = resolveBaseUrl(credentials);
		if (activeRuntime && activeRuntime.accountId === accountId && activeRuntime.token === token && activeRuntime.baseUrl === baseUrl) return activeRuntime.bot;
		const bot = await createAuthenticatedBot(credentials, signal);
		await bot.contextStore?.load();
		return bot;
	}
	async function sendTextWithBot(bot, request, signal) {
		signal?.throwIfAborted();
		await stateStore.load();
		if (!stateStore.getContextToken(request.chatId)) {
			if (stateStore.getContextTokenEntry(request.chatId)) throw new Error("wechat_context_token_expired: 微信回复窗口（24 小时）已过期，请先在微信中向机器人发送一条消息");
			throw new Error(`wechat_context_token_missing: 缺少用户 ${request.chatId} 的会话上下文，请先在微信向机器人发一条消息`);
		}
		const text = formatOutboundText(request);
		try {
			const remoteId = (await bot.send(request.chatId, text)).messageId?.trim() || `wechat:${randomUUID()}`;
			addOwnMessageId(remoteId);
			bot.stopTyping(request.chatId).catch(() => void 0);
			return { remoteId };
		} catch (error) {
			if (isWechatSessionExpiredError(error)) activeRuntime?.markSessionExpired();
			throw formatWechatSendError(error);
		}
	}
	return {
		id: "wechat",
		name: "微信",
		capabilities: WECHAT_CAPABILITIES,
		stateStore,
		async probe(credentials) {
			const accountId = credentials.appId?.trim();
			const token = credentials.appSecret?.trim();
			if (!accountId || !token) throw new Error("WeChat bot accountId and token are required");
			const baseUrl = resolveBaseUrl(credentials);
			let parsed;
			try {
				parsed = new URL(baseUrl);
			} catch {
				throw new Error("Invalid WeChat iLink base URL");
			}
			if (parsed.protocol !== "https:" && parsed.hostname !== "127.0.0.1" && parsed.hostname !== "localhost") throw new Error("WeChat iLink base URL must use HTTPS");
			return {
				botId: accountId,
				botName: "微信 ClawBot"
			};
		},
		async connect(credentials, hooks, signal) {
			signal?.throwIfAborted();
			const accountId = credentials.appId.trim();
			const token = credentials.appSecret.trim();
			if (!accountId || !token) throw new Error("WeChat bot accountId and token are required");
			await stateStore.prepareForAccount(accountId);
			const lifecycleController = new AbortController();
			let stopped = false;
			const baseUrl = resolveBaseUrl(credentials);
			const sdkCreds = toSdkCredentials(credentials);
			let statusState = {
				status: "connecting",
				botId: accountId,
				botName: "微信 ClawBot",
				lastError: null
			};
			const emitStatus = (patch) => {
				statusState = {
					...statusState,
					...patch
				};
				hooks.onStatusChange({ ...statusState });
			};
			const bot = new WeChatBot({
				storage: stateStore.createSdkStorage(sdkCreds),
				autoRelogin: false,
				logLevel: "silent",
				baseUrl,
				signal: lifecycleController.signal,
				botAgent: "dsh-supermesh/1.0",
				...options?.fetch ? { fetch: options.fetch } : {}
			});
			await bot.login();
			const markSessionExpired = () => {
				if (stopped) return;
				stateStore.resetForRelogin().catch(() => void 0);
				emitStatus({
					status: "error",
					lastError: "微信登录态已过期（ret=-14），请重新扫码登录"
				});
				bot.stop();
			};
			bot.onMessage(async (incoming) => {
				if (stopped) return;
				if (incoming.userId && incoming._contextToken) await stateStore.setContextToken(incoming.userId, incoming._contextToken);
				const normalized = normalizeWechatMessage(incoming, {
					ownMessageIds,
					botAccountId: accountId
				});
				if (!normalized) return;
				if (stateStore.hasDelivered(normalized.messageId)) return;
				bot.sendTyping(incoming.userId).catch(() => void 0);
				await hooks.onMessage(normalized);
				await stateStore.markDelivered(normalized.messageId);
			});
			let resolveStarted = null;
			let rejectStarted = null;
			const startedPromise = new Promise((resolve, reject) => {
				resolveStarted = resolve;
				rejectStarted = reject;
			});
			bot.on("poll:start", () => {
				if (stopped) return;
				emitStatus({
					status: "connected",
					botId: accountId,
					botName: statusState.botName ?? "微信 ClawBot",
					lastConnectedAt: (/* @__PURE__ */ new Date()).toISOString(),
					lastError: null
				});
				resolveStarted?.();
				resolveStarted = null;
				rejectStarted = null;
			});
			bot.on("poll:success", () => {
				if (stopped) return;
				if (statusState.status !== "connected" || statusState.lastError) emitStatus({
					status: "connected",
					lastConnectedAt: (/* @__PURE__ */ new Date()).toISOString(),
					lastError: null
				});
			});
			bot.on("session:expired", () => {
				markSessionExpired();
			});
			bot.on("error", (error) => {
				if (stopped) return;
				const message = error instanceof Error ? error.message : String(error);
				if (isWechatSessionExpiredError(error)) {
					markSessionExpired();
					return;
				}
				emitStatus({
					status: statusState.status === "connected" ? "connecting" : statusState.status,
					lastError: message
				});
			});
			const onExternalAbort = () => {
				lifecycleController.abort(signal?.reason);
				rejectStarted?.(signal?.reason instanceof Error ? signal.reason : /* @__PURE__ */ new Error("WeChat bot connection aborted"));
				resolveStarted = null;
				rejectStarted = null;
			};
			signal?.addEventListener("abort", onExternalAbort, { once: true });
			const runPromise = bot.start();
			runPromise.catch((error) => {
				if (stopped) return;
				const err = error instanceof Error ? error : new Error(String(error));
				if (rejectStarted) {
					rejectStarted(err);
					resolveStarted = null;
					rejectStarted = null;
					return;
				}
				emitStatus({
					status: "error",
					lastError: err.message
				});
			});
			const stopBot = async () => {
				if (stopped) return;
				stopped = true;
				signal?.removeEventListener("abort", onExternalAbort);
				if (activeRuntime?.bot === bot) activeRuntime = null;
				lifecycleController.abort();
				bot.stop();
				await runPromise.catch(() => void 0);
				await stateStore.flush().catch(() => void 0);
				emitStatus({ status: "disconnected" });
			};
			try {
				await startedPromise;
			} catch (error) {
				await stopBot();
				throw error;
			}
			activeRuntime = {
				accountId,
				token,
				baseUrl,
				bot,
				markSessionExpired
			};
			return {
				stop: stopBot,
				status: () => ({ ...statusState }),
				send: (request, sendSignal) => sendTextWithBot(bot, request, sendSignal)
			};
		},
		async send(request, credentials, signal) {
			return sendTextWithBot(await resolveBotForSend(credentials, signal), request, signal);
		},
		async downloadAttachment(attachment, _credentials, signal) {
			signal?.throwIfAborted();
			const descriptor = decodeWechatMediaKey(attachment.fileKey);
			if (!descriptor) throw new Error("wechat_attachment_descriptor_missing");
			const buffer = await downloader.download(descriptor.media, descriptor.aeskey);
			return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
		},
		async uploadMedia(uploadOptions, credentials, signal) {
			signal?.throwIfAborted();
			return (await resolveBotForSend(credentials, signal)).upload(uploadOptions);
		},
		async sendMedia(userId, content, credentials, signal) {
			signal?.throwIfAborted();
			await stateStore.load();
			if (!stateStore.getContextToken(userId)) throw new Error("wechat_context_token_expired: 微信回复窗口（24 小时）已过期或缺少上下文");
			const bot = await resolveBotForSend(credentials, signal);
			try {
				const remoteId = (await bot.send(userId, content)).messageId?.trim() || `wechat:${randomUUID()}`;
				addOwnMessageId(remoteId);
				return { remoteId };
			} catch (error) {
				if (isWechatSessionExpiredError(error)) activeRuntime?.markSessionExpired();
				throw formatWechatSendError(error);
			}
		},
		isGoneError: isWechatGoneError,
		resolveThreadRef(message) {
			return {
				refId: `dm:${message.senderId}`,
				...message.chatTitle ? { title: message.chatTitle } : {},
				...message.url ? { url: message.url } : {}
			};
		}
	};
}
const wechatDriver = createWechatDriver();
// src/channel/wechat/qr-bind.ts
async function renderWechatQrSvgDataUrl(url) {
	const trimmed = url.trim();
	if (!trimmed) throw new Error("QR URL must not be empty");
	const svg = await toString(trimmed, {
		type: "svg",
		margin: 1,
		width: 240
	});
	if (typeof svg !== "string" || !svg.trimStart().startsWith("<svg")) throw new Error("Failed to render QR SVG");
	return `data:image/svg+xml;base64,${Buffer.from(svg, "utf8").toString("base64")}`;
}
function startWechatQrBind(callbacks, options) {
	const controller = new AbortController();
	let cancelled = false;
	let qrSeq = 0;
	const cancel = () => {
		if (cancelled) return;
		cancelled = true;
		controller.abort();
	};
	const externalSignal = options?.signal;
	if (externalSignal?.aborted) {
		cancelled = true;
		return cancel;
	}
	const onExternalAbort = () => {
		cancel();
	};
	externalSignal?.addEventListener("abort", onExternalAbort, { once: true });
	const bot = new WeChatBot({
		storage: new MemoryStorage(),
		autoRelogin: false,
		logLevel: "silent",
		signal: controller.signal,
		botAgent: "dsh-supermesh/1.0",
		...options?.baseUrl ? { baseUrl: options.baseUrl } : {},
		...options?.fetch ? { fetch: options.fetch } : {}
	});
	bot.login({
		force: true,
		callbacks: {
			onQrUrl: async (qrUrl) => {
				if (cancelled) return;
				const seq = ++qrSeq;
				const qrCodeDataUrl = await renderWechatQrSvgDataUrl(qrUrl);
				if (cancelled || seq !== qrSeq) return;
				callbacks.onQr({
					qrUrl,
					qrCodeDataUrl
				});
			},
			onScanned: () => {
				if (cancelled) return;
				callbacks.onScanned?.();
			},
			onExpired: () => {
				if (cancelled) return;
				callbacks.onExpired?.();
			},
			onVerifyCode: () => {
				throw new Error("wechat_verify_code_required");
			}
		}
	}).then((creds) => {
		externalSignal?.removeEventListener("abort", onExternalAbort);
		if (cancelled) return;
		callbacks.onSuccess(creds);
	}).catch((error) => {
		externalSignal?.removeEventListener("abort", onExternalAbort);
		if (cancelled) return;
		const err = error instanceof Error ? error : new Error(String(error));
		if (err.message.toLowerCase().includes("expired")) {
			callbacks.onFailure(/* @__PURE__ */ new Error("qr_expired"));
			return;
		}
		callbacks.onFailure(err);
	});
	return () => {
		externalSignal?.removeEventListener("abort", onExternalAbort);
		cancel();
		bot.stop();
	};
}
// src/service/chat.ts
const AUTH_RETENTION_MS = 6e5;
const INITIAL_QR_WAIT_MS = 4e3;
const instances = /* @__PURE__ */ new Map();
const configLocks = /* @__PURE__ */ new Map();
const accountLocks = /* @__PURE__ */ new Map();
const authById = /* @__PURE__ */ new Map();
const activeAuthByChannel = /* @__PURE__ */ new Map();
let booted = false;
function ensureBooted() {
	if (booted) return;
	registerChatDriver(feishuDriver);
	registerChatDriver(qqDriver);
	registerChatDriver(wechatDriver);
	registerChatDriver(dsBotDriver);
	for (const driver of listChatDrivers()) if (!instances.has(driver.id)) instances.set(driver.id, buildChannelInstance(driver));
	booted = true;
}
function credentialKeys(id) {
	if (id === "feishu") return {
		appId: credentialRef("SUPERMESH_FEISHU_APP_ID"),
		appSecret: credentialRef("SUPERMESH_FEISHU_APP_SECRET")
	};
	if (id === "wechat") return {
		appId: credentialRef("SUPERMESH_WECHAT_ACCOUNT_ID"),
		appSecret: credentialRef("SUPERMESH_WECHAT_BOT_TOKEN")
	};
	return {
		appId: credentialRef("SUPERMESH_QQ_APP_ID"),
		appSecret: credentialRef("SUPERMESH_QQ_APP_SECRET")
	};
}
function tryCredentials() {
	try {
		return getServerContext(server).credentials;
	} catch {
		return null;
	}
}
function requireCredentials() {
	return getServerContext(server).credentials;
}
async function configStorageKey(id) {
	if (id === "ds-bot") {
		const { appId } = await channel.meshBot();
		return `chat-config:${id}:${encodeURIComponent(appId)}.json`;
	}
	return `chat-config:${id}.json`;
}
function serializeConfigWrite(id, fn) {
	const task = (configLocks.get(id) ?? Promise.resolve()).then(fn);
	const barrier = task.then(() => void 0, () => void 0);
	configLocks.set(id, barrier);
	return task.finally(() => {
		if (configLocks.get(id) === barrier) configLocks.delete(id);
	});
}
function serializeAccountSync(id, fn) {
	const task = (accountLocks.get(id) ?? Promise.resolve()).then(fn, fn);
	const barrier = task.then(() => void 0, () => void 0);
	accountLocks.set(id, barrier);
	return task.finally(() => {
		if (accountLocks.get(id) === barrier) accountLocks.delete(id);
	});
}
async function resolveStoredCredentials(id) {
	if (id === "ds-bot") {
		const { appId } = await channel.meshBot();
		return appId ? {
			appId,
			appSecret: ""
		} : null;
	}
	const creds = tryCredentials();
	if (!creds) return null;
	const keys = credentialKeys(id);
	const [appIdRef, appSecretRef, row] = await Promise.all([
		creds.resolve(keys.appId),
		creds.resolve(keys.appSecret),
		db.channel.findById(id)
	]);
	const appId = appIdRef?.value?.trim() ?? "";
	const appSecret = appSecretRef?.value?.trim() ?? "";
	if (!appId || !appSecret) return null;
	return {
		appId,
		appSecret,
		...row?.host ? { domain: row.host } : {}
	};
}
async function syncBotAccountStatus(driver, status) {
	await serializeAccountSync(driver.id, async () => {
		const existing = await db.channelAccount.findById(`${driver.id}:bot`);
		const online = status.status === "connected";
		if (existing) {
			const nextStatus = online ? "online" : "offline";
			if (status.botName && (existing.name !== status.botName || status.botAvatar !== void 0 && existing.avatar !== status.botAvatar)) await db.channelAccount.update(existing.id, {
				name: status.botName,
				...status.botAvatar !== void 0 ? { avatar: status.botAvatar } : {},
				status: nextStatus
			});
			else if (existing.status !== nextStatus) await db.channelAccount.setStatus(existing.id, nextStatus);
			return;
		}
		if (driver.id !== "ds-bot" && online && status.botName) await db.channelAccount.create({
			id: `${driver.id}:bot`,
			channelId: driver.id,
			role: "bot",
			name: status.botName,
			avatar: status.botAvatar ?? null,
			status: "online",
			createdAt: now()
		}).catch(() => void 0);
	});
}
async function channelEnabled(id) {
	const row = await db.channel.findById(id);
	return Boolean(row?.enabled) && (id !== "ds-bot" || (await channel.meshBot()).hasCredential);
}
function buildChannelInstance(driver) {
	return createChatChannel(driver, {
		loadCredentials: () => resolveStoredCredentials(driver.id),
		loadConfig: () => loadStoredConfig(driver.id),
		isEnabled: () => channelEnabled(driver.id),
		onStatusChange: (status) => {
			syncBotAccountStatus(driver, status);
		},
		wakeInbox: async () => {
			await inbox.deliverAnswers().catch(() => void 0);
			await inbox.deliver().catch(() => void 0);
		},
		evaluateObserver: createDshLlmObserverEvaluator()
	});
}
const OBSERVER_LAST_SPEAK_PREFIX$1 = "observer_last_speak:";
async function readLastSpeakAtMs(channelId, chatId) {
	const row = await db.sourceState.find(channelId, `${OBSERVER_LAST_SPEAK_PREFIX$1}${chatId}`);
	if (!row) return void 0;
	try {
		const parsed = JSON.parse(row.value);
		if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
			const atMs = parsed.atMs;
			if (typeof atMs === "number" && Number.isFinite(atMs)) return atMs;
		}
	} catch {}
}
async function getRuntimeStateSafe(id, config, nowMs) {
	ensureBooted();
	const instance = instances.get(id);
	if (instance) return instance.getObserverRuntimeState(nowMs);
	return {
		budget: {
			used: 0,
			limit: config.observer.hourlyBudget,
			remaining: config.observer.hourlyBudget <= 0 ? null : config.observer.hourlyBudget,
			windowResetAt: null
		},
		evaluating: {}
	};
}
function computeNextEvaluateAt(buffer, policy, readiness, evaluating, nowMs) {
	if (evaluating || !buffer || buffer.messages.length === 0) return null;
	if (readiness.ready) return new Date(nowMs).toISOString();
	if (readiness.reason === "quiet_debounce") {
		const quietAt = buffer.lastAtMs + policy.observer.quietSeconds * 1e3;
		const countEligible = policy.passiveMessageCount > 0 && buffer.messages.length >= policy.passiveMessageCount;
		let targetMs = quietAt;
		if (policy.observer.forceWaitSeconds > 0) {
			const forceWaitSeconds = countEligible ? policy.observer.forceWaitSeconds : Math.max(policy.passiveIntervalSeconds, policy.observer.forceWaitSeconds);
			const forceAt = buffer.firstAtMs + forceWaitSeconds * 1e3;
			targetMs = Math.min(targetMs, forceAt);
		}
		return new Date(targetMs).toISOString();
	}
	if (readiness.reason === "below_threshold" && policy.passiveIntervalSeconds > 0) return new Date(buffer.firstAtMs + policy.passiveIntervalSeconds * 1e3).toISOString();
	return null;
}
function buildLiveState(params) {
	const { channelEnabled, scope, listened, policy, buffer, evaluating, lastSpeakAtMs, lastRun, nowMs } = params;
	const bufferedCount = buffer?.messages.length ?? 0;
	const readiness = evaluateBufferReadiness(buffer, policy, nowMs);
	const cooldownMs = policy.observer.cooldownSeconds > 0 && lastSpeakAtMs !== void 0 ? lastSpeakAtMs + policy.observer.cooldownSeconds * 1e3 : void 0;
	const cooldownUntil = cooldownMs !== void 0 && cooldownMs > nowMs ? new Date(cooldownMs).toISOString() : null;
	const enabled = channelEnabled && scope === "group" && listened && policy.passiveGroupEnabled && policy.observer.enabled;
	return {
		phase: !enabled ? "disabled" : evaluating ? "evaluating" : bufferedCount > 0 ? "buffered" : cooldownUntil !== null ? "cooldown" : "idle",
		...evaluating ? { evaluating } : {},
		bufferedCount,
		...buffer?.firstAtMs ? { firstBufferedAt: new Date(buffer.firstAtMs).toISOString() } : {},
		...buffer?.lastAtMs ? { lastBufferedAt: new Date(buffer.lastAtMs).toISOString() } : {},
		readinessReason: readiness.reason,
		nextEvaluateAt: enabled ? computeNextEvaluateAt(buffer, policy, readiness, Boolean(evaluating), nowMs) : null,
		cooldownUntil,
		...lastRun ? { lastRun } : {}
	};
}
async function resolveChatTarget(input) {
	const explicitChannel = input.channelId?.trim();
	if (explicitChannel !== void 0 && explicitChannel !== "" && !isChatChannelId(explicitChannel)) throw new TypeError("channel_unsupported");
	let resolvedChannel = explicitChannel && isChatChannelId(explicitChannel) ? explicitChannel : void 0;
	let resolvedChatId = input.chatId?.trim() || void 0;
	const threadId = input.threadId?.trim();
	if (threadId) {
		const thread = await db.thread.findById(threadId);
		let threadChannel;
		let extractedScope = "group";
		let extractedChatId = "";
		if (thread) {
			if (!isChatChannelId(thread.channelId)) throw new TypeError("channel_unsupported");
			threadChannel = thread.channelId;
			const extracted = extractChatScopeAndId(thread.channelId, thread.refId);
			extractedScope = extracted.scope;
			extractedChatId = extracted.chatId;
		} else {
			const sep = threadId.indexOf(":");
			const prefix = sep > 0 ? threadId.slice(0, sep) : "";
			if (!isChatChannelId(prefix)) throw new TypeError("invalid_thread_id");
			threadChannel = prefix;
			const extracted = extractChatScopeAndId(prefix, threadId);
			extractedScope = extracted.scope;
			extractedChatId = extracted.chatId;
		}
		if (resolvedChannel && resolvedChannel !== threadChannel) throw new TypeError("conflicting_channel_id");
		resolvedChannel = threadChannel;
		if (input.scope === "group" && extractedScope === "direct" && !resolvedChatId) throw new TypeError("invalid_group_target");
		if (input.scope !== "channel" && !resolvedChatId && extractedScope === "group" && extractedChatId) resolvedChatId = extractedChatId;
	}
	if (input.scope === "channel") resolvedChatId = void 0;
	return {
		...resolvedChannel ? { channelId: resolvedChannel } : {},
		...resolvedChatId ? { chatId: resolvedChatId } : {}
	};
}
function validateOptionalStringArray(value) {
	if (value === void 0) return void 0;
	if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) throw new TypeError("invalid_observer_criteria");
	return value;
}
function applyTopicPatch(params) {
	const { existing, add, remove, replace, inherited, label } = params;
	if (replace !== void 0 && (add !== void 0 || remove !== void 0)) throw new TypeError("conflicting_topic_operations");
	const notes = [];
	if (replace !== void 0) {
		const seen = /* @__PURE__ */ new Map();
		for (const raw of replace) {
			const trimmed = raw.trim();
			if (!trimmed) continue;
			const key = trimmed.toLowerCase();
			if (!seen.has(key)) seen.set(key, trimmed);
		}
		return {
			next: [...seen.values()],
			notes
		};
	}
	const removeKeys = new Set((remove ?? []).map((item) => item.trim().toLowerCase()).filter(Boolean));
	const existingKeys = new Set(existing.map((item) => item.trim().toLowerCase()));
	const inheritedKeys = new Set((inherited ?? []).map((item) => item.trim().toLowerCase()));
	for (const raw of remove ?? []) {
		const trimmed = raw.trim();
		if (!trimmed) continue;
		const key = trimmed.toLowerCase();
		if (!existingKeys.has(key) && inheritedKeys.has(key)) notes.push(`${label}「${trimmed}」继承自渠道全局，未在本群单独配置；如需全局移除请设置 scope="channel"（省略 chatId），或将其加入本群对立列表覆盖。`);
	}
	const next = [];
	const seen = /* @__PURE__ */ new Set();
	for (const item of existing) {
		const trimmed = item.trim();
		if (!trimmed) continue;
		const key = trimmed.toLowerCase();
		if (removeKeys.has(key) || seen.has(key)) continue;
		seen.add(key);
		next.push(trimmed);
	}
	for (const raw of add ?? []) {
		const trimmed = raw.trim();
		if (!trimmed) continue;
		const key = trimmed.toLowerCase();
		if (!seen.has(key)) {
			seen.add(key);
			next.push(trimmed);
		}
	}
	return {
		next,
		notes
	};
}
function criteriaEqual(left, right) {
	const normalize = (value) => ({
		instructions: (value?.instructions ?? "").trim(),
		focusTopics: (value?.focusTopics ?? []).map((item) => item.trim()).filter(Boolean),
		ignoreTopics: (value?.ignoreTopics ?? []).map((item) => item.trim()).filter(Boolean)
	});
	return JSON.stringify(normalize(left)) === JSON.stringify(normalize(right));
}
function normalizeScopeFromRef(channelId, refId) {
	return extractChatScopeAndId(channelId, refId);
}
async function buildChannelOverviewAndRooms(id, nowMs) {
	ensureBooted();
	const driver = instances.get(id)?.driver;
	const [row, config, metas, buffers, archivedIds, threads] = await Promise.all([
		db.channel.findById(id),
		loadStoredConfig(id),
		listChatRoomMetas(id),
		listBufferedChats(id),
		listArchivedChatIds(id),
		db.thread.listByChannel(id)
	]);
	const runtimeState = await getRuntimeStateSafe(id, config, nowMs);
	const channelEnabled = Boolean(row?.enabled) && (id !== "ds-bot" || (await channel.meshBot()).hasCredential);
	const connectionStatus = instances.get(id)?.connectionStatus().status ?? "disconnected";
	const overview = {
		channelId: id,
		name: row?.name ?? driver?.name ?? formatChannelName(id),
		enabled: channelEnabled,
		connectionStatus,
		observerEnabled: id !== "ds-bot" && config.observer.enabled,
		budget: id === "ds-bot" ? {
			used: 0,
			limit: 0,
			remaining: null,
			windowResetAt: null
		} : runtimeState.budget,
		criteria: id === "ds-bot" ? {
			instructions: "",
			focusTopics: [],
			ignoreTopics: []
		} : {
			instructions: config.observer.criteria.instructions,
			focusTopics: [...config.observer.criteria.focusTopics],
			ignoreTopics: [...config.observer.criteria.ignoreTopics]
		}
	};
	const groupMap = /* @__PURE__ */ new Map();
	for (const group of config.groups) groupMap.set(group.chatId, group);
	const metaMap = /* @__PURE__ */ new Map();
	for (const meta of metas) metaMap.set(meta.chatId, meta);
	const bufferMap = /* @__PURE__ */ new Map();
	for (const buf of buffers) bufferMap.set(buf.chatId, buf);
	const threadMetaByChat = /* @__PURE__ */ new Map();
	for (const thread of threads) {
		if (thread.kind !== "chat") continue;
		const { scope, chatId } = normalizeScopeFromRef(id, thread.refId);
		if (!chatId) continue;
		const prev = threadMetaByChat.get(chatId);
		if (!prev || thread.updatedAt > (prev.updatedAt ?? "")) threadMetaByChat.set(chatId, {
			scope,
			...thread.title ? { title: thread.title } : {},
			updatedAt: thread.updatedAt
		});
	}
	const allChatIds = /* @__PURE__ */ new Set([
		...groupMap.keys(),
		...metaMap.keys(),
		...bufferMap.keys(),
		...archivedIds,
		...threadMetaByChat.keys(),
		...Object.keys(runtimeState.evaluating)
	]);
	const rooms = await Promise.all([...allChatIds].map(async (chatId) => {
		const override = groupMap.get(chatId);
		const meta = metaMap.get(chatId);
		const buffer = bufferMap.get(chatId);
		const threadInfo = threadMetaByChat.get(chatId);
		const [archived, runs, lastSpeakAtMs] = await Promise.all([
			readChatArchive(id, chatId),
			readObserverRuns(id, chatId, 1),
			readLastSpeakAtMs(id, chatId)
		]);
		const lastArchived = archived.at(-1);
		const scope = override ? "group" : meta?.scope ?? threadInfo?.scope ?? lastArchived?.scope ?? "group";
		const policy = resolveGroupPolicy(config, chatId);
		const listened = scope === "group" ? isGroupListened(config, chatId) : true;
		const title = sanitizeChatTitle(override?.name || meta?.title || buffer?.chatTitle || threadInfo?.title || "") || chatId;
		const lastMessageAt = meta?.lastMessageAt || lastArchived?.createdAt || (buffer?.lastAtMs ? new Date(buffer.lastAtMs).toISOString() : void 0) || threadInfo?.updatedAt;
		const lastMessagePreview = sanitizeChatText(meta?.lastMessagePreview || lastArchived?.text || buffer?.messages.at(-1)?.text || "").replace(/\s+/g, " ").trim().slice(0, 140) || void 0;
		const lastSenderName = meta?.lastSenderName || lastArchived?.senderName || buffer?.messages.at(-1)?.senderName;
		return {
			channelId: id,
			chatId,
			scope,
			title,
			configured: Boolean(override),
			listened,
			passiveGroupEnabled: scope === "group" ? policy.passiveGroupEnabled : false,
			passiveTicketPolicy: policy.passiveTicketPolicy,
			...policy.defaultProjectId ? { defaultProjectId: policy.defaultProjectId } : {},
			archivedCount: archived.length,
			...lastMessageAt ? { lastMessageAt } : {},
			...lastMessagePreview ? { lastMessagePreview } : {},
			...lastSenderName ? { lastSenderName } : {},
			live: buildLiveState({
				channelEnabled,
				scope,
				listened,
				policy,
				buffer,
				evaluating: runtimeState.evaluating[chatId],
				lastSpeakAtMs,
				lastRun: runs[0],
				nowMs
			})
		};
	}));
	rooms.sort((a, b) => {
		const aEval = a.live.phase === "evaluating" ? 1 : 0;
		const bEval = b.live.phase === "evaluating" ? 1 : 0;
		if (aEval !== bEval) return bEval - aEval;
		const aTime = a.lastMessageAt ?? "";
		const bTime = b.lastMessageAt ?? "";
		if (aTime !== bTime) return bTime.localeCompare(aTime);
		return a.chatId.localeCompare(b.chatId);
	});
	return {
		overview,
		config,
		rooms
	};
}
async function buildChannelObserverSummary(channelId, options) {
	const [{ overview, config, rooms }, recentChanges, recentRuns] = await Promise.all([
		buildChannelOverviewAndRooms(channelId, options.nowMs),
		readObserverCriteriaChanges(channelId, options.targetChatId, 20),
		options.includeRuns ? options.targetChatId ? readObserverRuns(channelId, options.targetChatId, options.runLimit) : listRecentObserverRuns(channelId, options.runLimit) : Promise.resolve(void 0)
	]);
	const roomById = new Map(rooms.map((room) => [room.chatId, room]));
	const configuredIds = new Set(config.groups.map((item) => item.chatId));
	const groups = config.groups.map((group) => {
		const liveRoom = roomById.get(group.chatId);
		return {
			chatId: group.chatId,
			...group.name || liveRoom?.title ? { name: group.name ?? liveRoom?.title } : {},
			enabled: group.enabled !== false,
			passiveGroupEnabled: group.passiveGroupEnabled ?? config.passiveGroupEnabled,
			...group.defaultProjectId ? { defaultProjectId: group.defaultProjectId } : {},
			...group.observerCriteria ? { observerCriteria: { ...group.observerCriteria } } : {},
			effectiveCriteria: mergeObserverCriteria(config.observer.criteria, group.observerCriteria),
			...liveRoom ? { live: liveRoom.live } : {}
		};
	});
	for (const room of rooms) {
		if (room.scope !== "group" || configuredIds.has(room.chatId)) continue;
		const resolved = resolveGroupPolicy(config, room.chatId);
		groups.push({
			chatId: room.chatId,
			...room.title !== room.chatId ? { name: room.title } : {},
			enabled: room.listened,
			passiveGroupEnabled: resolved.passiveGroupEnabled,
			...resolved.defaultProjectId ? { defaultProjectId: resolved.defaultProjectId } : {},
			effectiveCriteria: resolved.observer.criteria,
			live: room.live
		});
	}
	const trimmedChatId = options.targetChatId?.trim();
	let targetGroup;
	if (trimmedChatId) {
		const found = groups.find((item) => item.chatId === trimmedChatId);
		if (found) targetGroup = found;
		else {
			const resolved = resolveGroupPolicy(config, trimmedChatId);
			targetGroup = {
				chatId: trimmedChatId,
				enabled: isGroupListened(config, trimmedChatId),
				passiveGroupEnabled: resolved.passiveGroupEnabled,
				...resolved.defaultProjectId ? { defaultProjectId: resolved.defaultProjectId } : {},
				effectiveCriteria: resolved.observer.criteria
			};
		}
	}
	return {
		channelId,
		name: overview.name,
		channelEnabled: overview.enabled,
		connectionStatus: overview.connectionStatus,
		observerEnabled: overview.observerEnabled,
		budget: overview.budget,
		criteria: overview.criteria,
		groups,
		...trimmedChatId ? { targetGroup: targetGroup ?? null } : {},
		...recentRuns ? { recentRuns } : {},
		recentChanges
	};
}
async function loadStoredConfig(id, key) {
	const config = normalizeChatConfig(await storage.getItem(key ?? await configStorageKey(id)));
	return id === "ds-bot" ? sanitizeDsBotConfig(config) : config;
}
function mergeChatConfigPatch(currentConfig, chatPatch) {
	return normalizeChatConfig({
		...currentConfig,
		...chatPatch,
		access: chatPatch.access ? {
			...currentConfig.access,
			...chatPatch.access
		} : currentConfig.access,
		observer: chatPatch.observer ? {
			...currentConfig.observer,
			...chatPatch.observer,
			criteria: chatPatch.observer.criteria ? {
				...currentConfig.observer.criteria,
				...chatPatch.observer.criteria
			} : currentConfig.observer.criteria
		} : currentConfig.observer,
		updatedAt: now()
	});
}
function pruneAuthSessions() {
	const cutoff = Date.now() - AUTH_RETENTION_MS;
	for (const [id, session] of authById) if (session.finishedAt !== void 0 && session.finishedAt < cutoff) authById.delete(id);
}
function snapshotAuth(session) {
	return {
		...session.view,
		...session.view.account ? { account: { ...session.view.account } } : {}
	};
}
function cancelAuthSession(session) {
	if (!session.controller.signal.aborted) session.controller.abort(/* @__PURE__ */ new Error("chat_auth_cancelled"));
	session.stopQr?.();
	if (session.view.status === "pending") session.view = {
		...session.view,
		status: "failed",
		error: "cancelled",
		output: "Authentication cancelled."
	};
	session.finishedAt ??= Date.now();
	if (activeAuthByChannel.get(session.view.channelId) === session) activeAuthByChannel.delete(session.view.channelId);
}
function normalizeOptionalHost(id, rawHost, currentHost) {
	if (rawHost === void 0) return currentHost;
	const trimmed = rawHost.trim();
	if (!trimmed) return null;
	let parsed;
	try {
		parsed = new URL(trimmed);
	} catch {
		throw new TypeError("invalid_channel_host");
	}
	if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== "/") throw new TypeError("invalid_channel_host");
	if (id === "qq") return null;
	return parsed.origin;
}
async function storeCredentialPair(id, appId, appSecret) {
	const creds = requireCredentials();
	const keys = credentialKeys(id);
	const [prevId, prevSecret] = await Promise.all([creds.resolve(keys.appId), creds.resolve(keys.appSecret)]);
	await creds.set(keys.appId, appId);
	await creds.set(keys.appSecret, appSecret);
	return {
		previousAppId: prevId?.value,
		previousAppSecret: prevSecret?.value
	};
}
async function restoreCredentialPair(id, backup) {
	const creds = requireCredentials();
	const keys = credentialKeys(id);
	if (backup.previousAppId !== void 0) await creds.set(keys.appId, backup.previousAppId);
	else await creds.unset(keys.appId);
	if (backup.previousAppSecret !== void 0) await creds.set(keys.appSecret, backup.previousAppSecret);
	else await creds.unset(keys.appSecret);
}
const chat = defineService({
	async start(signal) {
		ensureBooted();
		await Promise.allSettled([...instances.values()].map((item) => item.start(signal)));
		return async () => {
			await chat.stop();
		};
	},
	async stop() {
		for (const session of activeAuthByChannel.values()) cancelAuthSession(session);
		activeAuthByChannel.clear();
		await Promise.allSettled([...instances.values()].map((item) => item.stop()));
		await Promise.all(accountLocks.values());
	},
	async reconcile(channelId, signal) {
		ensureBooted();
		if (channelId) {
			const item = instances.get(channelId);
			if (item) await item.reconcile(signal);
			return;
		}
		await Promise.allSettled([...instances.values()].map((item) => item.reconcile(signal)));
	},
	async flushAll(signal) {
		ensureBooted();
		const all = [];
		for (const item of instances.values()) {
			signal?.throwIfAborted();
			const flushed = await item.flush(signal);
			for (const entry of flushed) all.push({
				channelId: item.id,
				...entry
			});
		}
		return all;
	},
	async tickPassiveAll(nowMs) {
		ensureBooted();
		const triggered = [];
		for (const item of instances.values()) {
			const ids = await item.tickPassiveFlush(nowMs);
			triggered.push(...ids);
		}
		return triggered;
	},
	getChannel(id) {
		ensureBooted();
		return isChatChannelId(id) ? instances.get(id) : void 0;
	},
	listChannels() {
		ensureBooted();
		return [...instances.values()];
	},
	async loadConfig(id) {
		return loadStoredConfig(id);
	},
	async listMembers(id) {
		ensureBooted();
		if (!isChatChannelId(id) || isPrivateChatChannel(id)) throw new TypeError("channel_unsupported");
		const [config, rawMembers, metas, mesh] = await Promise.all([
			loadStoredConfig(id),
			readChatKnownMembers(id),
			listChatRoomMetas(id),
			id === "ds-bot" ? channel.meshBot() : void 0
		]);
		const groupNames = /* @__PURE__ */ new Map();
		for (const group of config.groups) if (group.name?.trim()) groupNames.set(group.chatId, group.name.trim());
		const metaTitles = /* @__PURE__ */ new Map();
		for (const meta of metas) if (meta.title?.trim()) metaTitles.set(meta.chatId, meta.title.trim());
		return {
			channelId: id,
			members: (mesh ? rawMembers.filter((item) => item.senderId === `ds-bot:${mesh.appId}:user` || item.senderId.startsWith(`ds-bot:${mesh.appId}:bot:`)) : rawMembers).map((item) => {
				const rawChatTitle = groupNames.get(item.chatId) || metaTitles.get(item.chatId) || item.chatTitle;
				const chatTitle = rawChatTitle ? sanitizeChatTitle(rawChatTitle) : void 0;
				const boundAccount = resolveBoundAccount(config, item.senderId);
				return {
					...item,
					...chatTitle ? { chatTitle } : {},
					...boundAccount ? { boundAccount } : {}
				};
			})
		};
	},
	async getObserverRules(query, legacyChatId) {
		ensureBooted();
		const normalized = typeof query === "string" ? {
			channelId: query,
			...legacyChatId ? { chatId: legacyChatId } : {},
			includeRuns: true,
			runLimit: 10
		} : {
			includeRuns: true,
			runLimit: 10,
			...query
		};
		const resolved = await resolveChatTarget({
			threadId: normalized.threadId,
			channelId: normalized.channelId,
			chatId: normalized.chatId
		});
		if (resolved.channelId && isPrivateChatChannel(resolved.channelId)) throw new TypeError("channel_unsupported");
		const runLimit = Math.max(1, Math.min(50, Math.trunc(normalized.runLimit ?? 10)));
		const includeRuns = normalized.includeRuns !== false;
		const nowMs = Date.now();
		const ids = resolved.channelId ? [resolved.channelId] : listCollaborativeChatChannelIds();
		return {
			channels: await Promise.all(ids.map((id) => buildChannelObserverSummary(id, {
				targetChatId: resolved.chatId,
				includeRuns,
				runLimit,
				nowMs
			}))),
			...resolved.channelId ? { resolvedTarget: {
				channelId: resolved.channelId,
				...resolved.chatId ? { chatId: resolved.chatId } : {}
			} } : {}
		};
	},
	async updateObserverCriteria(input) {
		ensureBooted();
		if (!input || typeof input !== "object" || Array.isArray(input)) throw new TypeError("invalid_observer_criteria");
		const allowedKeys = /* @__PURE__ */ new Set([
			"threadId",
			"channelId",
			"chatId",
			"scope",
			"instructions",
			"focusTopics",
			"ignoreTopics",
			"addFocusTopics",
			"removeFocusTopics",
			"replaceFocusTopics",
			"addIgnoreTopics",
			"removeIgnoreTopics",
			"replaceIgnoreTopics",
			"actor",
			"reason"
		]);
		if (Object.keys(input).some((key) => !allowedKeys.has(key))) throw new TypeError("invalid_observer_criteria");
		if (input.threadId !== void 0 && typeof input.threadId !== "string") throw new TypeError("invalid_observer_criteria");
		if (input.channelId !== void 0 && typeof input.channelId !== "string") throw new TypeError("invalid_observer_criteria");
		if (input.chatId !== void 0 && typeof input.chatId !== "string") throw new TypeError("invalid_observer_criteria");
		if (input.scope !== void 0 && input.scope !== "channel" && input.scope !== "group") throw new TypeError("invalid_observer_criteria");
		if (input.instructions !== void 0 && typeof input.instructions !== "string") throw new TypeError("invalid_observer_criteria");
		if (input.actor !== void 0 && input.actor !== "human" && input.actor !== "orchestrator") throw new TypeError("invalid_observer_criteria");
		if (input.reason !== void 0 && typeof input.reason !== "string") throw new TypeError("invalid_observer_criteria");
		const replaceFocusTopics = validateOptionalStringArray(input.replaceFocusTopics ?? input.focusTopics);
		const addFocusTopics = validateOptionalStringArray(input.addFocusTopics);
		const removeFocusTopics = validateOptionalStringArray(input.removeFocusTopics);
		const replaceIgnoreTopics = validateOptionalStringArray(input.replaceIgnoreTopics ?? input.ignoreTopics);
		const addIgnoreTopics = validateOptionalStringArray(input.addIgnoreTopics);
		const removeIgnoreTopics = validateOptionalStringArray(input.removeIgnoreTopics);
		if (!(input.instructions !== void 0 || replaceFocusTopics !== void 0 || addFocusTopics !== void 0 || removeFocusTopics !== void 0 || replaceIgnoreTopics !== void 0 || addIgnoreTopics !== void 0 || removeIgnoreTopics !== void 0)) throw new TypeError("invalid_observer_criteria");
		const resolved = await resolveChatTarget({
			threadId: input.threadId,
			channelId: input.channelId,
			chatId: input.chatId,
			scope: input.scope
		});
		if (!resolved.channelId || isPrivateChatChannel(resolved.channelId)) throw new TypeError("channel_unsupported");
		if (resolved.channelId === "ds-bot") throw new TypeError("channel_unsupported");
		const targetChannelId = resolved.channelId;
		const targetChatId = resolved.chatId;
		const notes = [];
		let beforeSnapshot = {};
		let afterSnapshot = {};
		await serializeConfigWrite(targetChannelId, async () => {
			const key = await configStorageKey(targetChannelId);
			const current = await loadStoredConfig(targetChannelId, key);
			let updatedRaw;
			if (targetChatId) {
				const nextGroups = current.groups.map((group) => ({ ...group }));
				const idx = nextGroups.findIndex((group) => group.chatId === targetChatId);
				const priorCriteria = idx >= 0 ? { ...nextGroups[idx].observerCriteria } : {};
				beforeSnapshot = {
					...priorCriteria.instructions !== void 0 ? { instructions: priorCriteria.instructions } : {},
					...priorCriteria.focusTopics !== void 0 ? { focusTopics: [...priorCriteria.focusTopics] } : {},
					...priorCriteria.ignoreTopics !== void 0 ? { ignoreTopics: [...priorCriteria.ignoreTopics] } : {}
				};
				const focusResult = replaceFocusTopics !== void 0 || addFocusTopics !== void 0 || removeFocusTopics !== void 0 ? applyTopicPatch({
					existing: priorCriteria.focusTopics ?? [],
					add: addFocusTopics,
					remove: removeFocusTopics,
					replace: replaceFocusTopics,
					inherited: current.observer.criteria.focusTopics,
					label: "关注主题"
				}) : null;
				const ignoreResult = replaceIgnoreTopics !== void 0 || addIgnoreTopics !== void 0 || removeIgnoreTopics !== void 0 ? applyTopicPatch({
					existing: priorCriteria.ignoreTopics ?? [],
					add: addIgnoreTopics,
					remove: removeIgnoreTopics,
					replace: replaceIgnoreTopics,
					inherited: current.observer.criteria.ignoreTopics,
					label: "忽略主题"
				}) : null;
				if (focusResult) notes.push(...focusResult.notes);
				if (ignoreResult) notes.push(...ignoreResult.notes);
				const mergedGroupCriteria = {
					...priorCriteria,
					...input.instructions !== void 0 ? { instructions: input.instructions } : {},
					...focusResult ? { focusTopics: focusResult.next } : {},
					...ignoreResult ? { ignoreTopics: ignoreResult.next } : {}
				};
				if (idx >= 0) nextGroups[idx] = {
					...nextGroups[idx],
					observerCriteria: mergedGroupCriteria
				};
				else nextGroups.push({
					chatId: targetChatId,
					observerCriteria: mergedGroupCriteria
				});
				updatedRaw = normalizeChatConfig({
					...current,
					groups: nextGroups,
					updatedAt: now()
				});
				const savedGroup = updatedRaw.groups.find((group) => group.chatId === targetChatId);
				afterSnapshot = savedGroup?.observerCriteria ? { ...savedGroup.observerCriteria } : {};
			} else {
				beforeSnapshot = {
					instructions: current.observer.criteria.instructions,
					focusTopics: [...current.observer.criteria.focusTopics],
					ignoreTopics: [...current.observer.criteria.ignoreTopics]
				};
				const focusResult = replaceFocusTopics !== void 0 || addFocusTopics !== void 0 || removeFocusTopics !== void 0 ? applyTopicPatch({
					existing: current.observer.criteria.focusTopics,
					add: addFocusTopics,
					remove: removeFocusTopics,
					replace: replaceFocusTopics,
					label: "关注主题"
				}) : null;
				const ignoreResult = replaceIgnoreTopics !== void 0 || addIgnoreTopics !== void 0 || removeIgnoreTopics !== void 0 ? applyTopicPatch({
					existing: current.observer.criteria.ignoreTopics,
					add: addIgnoreTopics,
					remove: removeIgnoreTopics,
					replace: replaceIgnoreTopics,
					label: "忽略主题"
				}) : null;
				updatedRaw = normalizeChatConfig({
					...current,
					observer: {
						...current.observer,
						criteria: {
							instructions: input.instructions !== void 0 ? input.instructions : current.observer.criteria.instructions,
							focusTopics: focusResult ? focusResult.next : current.observer.criteria.focusTopics,
							ignoreTopics: ignoreResult ? ignoreResult.next : current.observer.criteria.ignoreTopics
						}
					},
					updatedAt: now()
				});
				afterSnapshot = {
					instructions: updatedRaw.observer.criteria.instructions,
					focusTopics: [...updatedRaw.observer.criteria.focusTopics],
					ignoreTopics: [...updatedRaw.observer.criteria.ignoreTopics]
				};
			}
			await storage.setItem(key, updatedRaw);
			return updatedRaw;
		});
		const change = {
			id: randomUUID(),
			channelId: targetChannelId,
			...targetChatId ? { chatId: targetChatId } : {},
			scope: targetChatId ? "group" : "channel",
			actor: input.actor ?? "human",
			reason: (input.reason?.trim() || (input.actor === "orchestrator" ? "主编排自主调优旁听规则" : "人工更新旁听规则")).slice(0, 300),
			at: now(),
			before: beforeSnapshot,
			after: afterSnapshot
		};
		await recordObserverCriteriaChange(targetChannelId, change);
		return {
			...await buildChannelObserverSummary(targetChannelId, {
				targetChatId,
				includeRuns: false,
				runLimit: 10,
				nowMs: Date.now()
			}),
			change,
			...notes.length > 0 ? { notes } : {}
		};
	},
	async listRooms(query) {
		ensureBooted();
		if (query?.channelId !== void 0 && (!isChatChannelId(query.channelId) || isPrivateChatChannel(query.channelId))) throw new TypeError("channel_unsupported");
		const nowMs = Date.now();
		const channelIds = query?.channelId ? [query.channelId] : listCollaborativeChatChannelIds();
		const perChannel = await Promise.all(channelIds.map((id) => buildChannelOverviewAndRooms(id, nowMs)));
		const channels = perChannel.map((item) => item.overview);
		let rooms = perChannel.flatMap((item) => item.rooms);
		const scopeFilter = query?.scope ?? "group";
		if (scopeFilter !== "all") rooms = rooms.filter((room) => room.scope === scopeFilter);
		const needle = query?.query?.trim().toLowerCase();
		if (needle) rooms = rooms.filter((room) => room.title.toLowerCase().includes(needle) || room.chatId.toLowerCase().includes(needle) || (room.lastMessagePreview?.toLowerCase().includes(needle) ?? false) || (room.lastSenderName?.toLowerCase().includes(needle) ?? false));
		rooms.sort((a, b) => {
			const aEval = a.live.phase === "evaluating" ? 1 : 0;
			const bEval = b.live.phase === "evaluating" ? 1 : 0;
			if (aEval !== bEval) return bEval - aEval;
			const aTime = a.lastMessageAt ?? "";
			const bTime = b.lastMessageAt ?? "";
			if (aTime !== bTime) return bTime.localeCompare(aTime);
			return a.chatId.localeCompare(b.chatId);
		});
		return {
			channels,
			rooms
		};
	},
	async getRoomDetail(channelId, chatId, query) {
		ensureBooted();
		if (!isChatChannelId(channelId)) throw new TypeError("channel_unsupported");
		const targetChatId = chatId.trim();
		if (!targetChatId) throw new TypeError("invalid_chat_id");
		const nowMs = Date.now();
		const runLimit = Math.max(1, Math.min(100, Math.trunc(query?.runLimit ?? 100)));
		const [{ overview, config, rooms }, archived, buffer, dismissedRanges, runs, changes, roomMeta, lastSpeakAtMs] = await Promise.all([
			buildChannelOverviewAndRooms(channelId, nowMs),
			readChatArchive(channelId, targetChatId),
			readPassiveBuffer(channelId, targetChatId),
			readDismissedRanges(channelId, targetChatId),
			readObserverRuns(channelId, targetChatId, runLimit),
			readObserverCriteriaChanges(channelId, targetChatId, 50),
			readChatRoomMeta(channelId, targetChatId),
			readLastSpeakAtMs(channelId, targetChatId)
		]);
		const policy = resolveGroupPolicy(config, targetChatId);
		const groupOverride = config.groups.find((group) => group.chatId === targetChatId);
		const runtimeState = await getRuntimeStateSafe(channelId, config, nowMs);
		const existingRoom = rooms.find((item) => item.chatId === targetChatId);
		const scope = existingRoom?.scope ?? roomMeta?.scope ?? (groupOverride ? "group" : "group");
		const listened = scope === "group" ? isGroupListened(config, targetChatId) : true;
		const room = existingRoom ?? {
			channelId,
			chatId: targetChatId,
			scope,
			title: sanitizeChatTitle(groupOverride?.name || roomMeta?.title || "") || targetChatId,
			configured: Boolean(groupOverride),
			listened,
			passiveGroupEnabled: scope === "group" ? policy.passiveGroupEnabled : false,
			passiveTicketPolicy: policy.passiveTicketPolicy,
			...policy.defaultProjectId ? { defaultProjectId: policy.defaultProjectId } : {},
			archivedCount: archived.length,
			...roomMeta?.lastMessageAt ? { lastMessageAt: roomMeta.lastMessageAt } : {},
			...roomMeta?.lastMessagePreview ? { lastMessagePreview: sanitizeChatText(roomMeta.lastMessagePreview) } : {},
			...roomMeta?.lastSenderName ? { lastSenderName: roomMeta.lastSenderName } : {},
			live: buildLiveState({
				channelEnabled: overview.enabled,
				scope,
				listened,
				policy,
				buffer,
				evaluating: runtimeState.evaluating[targetChatId],
				lastSpeakAtMs,
				lastRun: runs[0],
				nowMs
			})
		};
		const bufferedIds = new Set((buffer?.messages ?? []).map((item) => item.messageId));
		const dismissedByIndex = mapDismissedIndices(archived, dismissedRanges);
		const notifyRuns = runs.filter((run) => run.outcome === "notify" && run.fromMessageId && run.toMessageId);
		const idToIndex = /* @__PURE__ */ new Map();
		archived.forEach((msg, index) => idToIndex.set(msg.messageId, index));
		const notifiedByIndex = /* @__PURE__ */ new Map();
		for (const run of notifyRuns) {
			const start = idToIndex.get(run.fromMessageId);
			const end = idToIndex.get(run.toMessageId);
			if (start !== void 0 && end !== void 0 && end >= start) {
				for (let i = start; i <= end; i++) if (!notifiedByIndex.has(i)) notifiedByIndex.set(i, run);
			}
		}
		let dismissedCount = 0;
		const allMessages = archived.map((msg, index) => {
			const dismissed = dismissedByIndex.get(index);
			const notifyRun = notifiedByIndex.get(index);
			const isDirect = Boolean(msg.mentionedBot || msg.scope === "direct" || scope === "direct");
			let status;
			if (msg.isBot) status = "bot";
			else if (bufferedIds.has(msg.messageId)) status = "buffered";
			else if (isDirect) status = "direct";
			else if (notifyRun) status = "notified";
			else if (msg.triggerId) status = "followed";
			else if (dismissed) status = "dismissed";
			else status = "archived";
			if (status === "dismissed") dismissedCount += 1;
			const resolvedTriggerId = msg.triggerId ?? notifyRun?.triggerId;
			const resolvedThreadId = msg.threadId ?? notifyRun?.threadId ?? (resolvedTriggerId ? resolvedTriggerId.split(":msg:")[0]?.split(":batch:")[0] : void 0);
			return {
				messageId: msg.messageId,
				senderId: msg.senderId,
				senderName: msg.senderName || msg.senderId,
				isBot: Boolean(msg.isBot),
				text: msg.text,
				createdAt: msg.createdAt,
				status,
				...msg.kind ? { kind: msg.kind } : {},
				...msg.imagePaths?.length ? { imagePaths: msg.imagePaths } : {},
				...msg.attachments?.length ? { attachments: msg.attachments } : {},
				...msg.replyToMessageId ? { replyToMessageId: msg.replyToMessageId } : {},
				...msg.rootId ? { rootId: msg.rootId } : {},
				...dismissed ? { dismissedReason: dismissed.reason } : {},
				...notifyRun ? {
					runId: notifyRun.id,
					...notifyRun.title ? { runTitle: notifyRun.title } : {}
				} : {},
				...resolvedTriggerId ? { triggerId: resolvedTriggerId } : {},
				...resolvedThreadId ? { threadId: resolvedThreadId } : {}
			};
		});
		const includeDismissed = query?.includeDismissed !== false;
		const statusFilter = query?.status ?? "all";
		const needle = query?.query?.trim().toLowerCase();
		const messages = allMessages.filter((msg) => {
			if (!includeDismissed && msg.status === "dismissed" && statusFilter !== "dismissed") return false;
			if (statusFilter !== "all" && msg.status !== statusFilter) return false;
			if (needle) {
				const hitText = msg.text.toLowerCase().includes(needle);
				const hitSender = msg.senderName.toLowerCase().includes(needle) || msg.senderId.toLowerCase().includes(needle);
				const hitAttachment = msg.attachments?.some((item) => item.fileName?.toLowerCase().includes(needle)) ?? false;
				const hitReason = (msg.dismissedReason?.toLowerCase().includes(needle) ?? false) || (msg.runTitle?.toLowerCase().includes(needle) ?? false);
				if (!hitText && !hitSender && !hitAttachment && !hitReason) return false;
			}
			return true;
		});
		const ownFocusTopics = [...groupOverride?.observerCriteria?.focusTopics ?? []];
		const ownIgnoreTopics = [...groupOverride?.observerCriteria?.ignoreTopics ?? []];
		const ownFocusKeys = new Set(ownFocusTopics.map((item) => item.toLowerCase()));
		const ownIgnoreKeys = new Set(ownIgnoreTopics.map((item) => item.toLowerCase()));
		const inheritedFocusTopics = config.observer.criteria.focusTopics.filter((item) => !ownFocusKeys.has(item.toLowerCase()) && !ownIgnoreKeys.has(item.toLowerCase()));
		const inheritedIgnoreTopics = config.observer.criteria.ignoreTopics.filter((item) => !ownIgnoreKeys.has(item.toLowerCase()) && !ownFocusKeys.has(item.toLowerCase()));
		return {
			room,
			channel: overview,
			policy: {
				directEnabled: policy.directEnabled,
				passiveGroupEnabled: policy.passiveGroupEnabled,
				passiveIntervalSeconds: policy.passiveIntervalSeconds,
				passiveMessageCount: policy.passiveMessageCount,
				passiveTicketPolicy: policy.passiveTicketPolicy,
				...policy.defaultProjectId ? { defaultProjectId: policy.defaultProjectId } : {},
				observer: {
					enabled: policy.observer.enabled,
					quietSeconds: policy.observer.quietSeconds,
					forceMessageCount: policy.observer.forceMessageCount,
					forceWaitSeconds: policy.observer.forceWaitSeconds,
					cooldownSeconds: policy.observer.cooldownSeconds,
					hourlyBudget: policy.observer.hourlyBudget
				}
			},
			rules: {
				channelCriteria: {
					instructions: config.observer.criteria.instructions,
					focusTopics: [...config.observer.criteria.focusTopics],
					ignoreTopics: [...config.observer.criteria.ignoreTopics]
				},
				groupCriteria: groupOverride?.observerCriteria ? {
					...groupOverride.observerCriteria.instructions !== void 0 ? { instructions: groupOverride.observerCriteria.instructions } : {},
					...groupOverride.observerCriteria.focusTopics !== void 0 ? { focusTopics: [...groupOverride.observerCriteria.focusTopics] } : {},
					...groupOverride.observerCriteria.ignoreTopics !== void 0 ? { ignoreTopics: [...groupOverride.observerCriteria.ignoreTopics] } : {}
				} : {},
				effectiveCriteria: policy.observer.criteria,
				inheritedFocusTopics,
				ownFocusTopics,
				inheritedIgnoreTopics,
				ownIgnoreTopics,
				changes
			},
			totalMessages: allMessages.length,
			dismissedCount,
			messages,
			runs
		};
	},
	async triggerRoomObserver(channelId, chatId, signal) {
		ensureBooted();
		if (!isChatChannelId(channelId) || isPrivateChatChannel(channelId)) throw new TypeError("channel_unsupported");
		if (channelId === "ds-bot") throw new TypeError("channel_unsupported");
		const instance = instances.get(channelId);
		if (!instance) throw new TypeError("channel_unsupported");
		return instance.triggerManualObserver(chatId, signal);
	},
	async getCredentialsSummary(id) {
		if (id === "ds-bot") {
			const { appId, hasCredential } = await channel.meshBot();
			return {
				hasCredential,
				appId
			};
		}
		const creds = tryCredentials();
		if (!creds) return {
			hasCredential: false,
			appId: ""
		};
		const keys = credentialKeys(id);
		const [appIdRef, appSecretRef] = await Promise.all([creds.resolve(keys.appId), creds.resolve(keys.appSecret)]);
		const appId = appIdRef?.value?.trim() ?? "";
		const appSecret = appSecretRef?.value?.trim() ?? "";
		return {
			hasCredential: Boolean(appId && appSecret),
			appId
		};
	},
	statusOf(id) {
		ensureBooted();
		return instances.get(id)?.connectionStatus() ?? { status: "disconnected" };
	},
	async saveConfig(id, patch) {
		ensureBooted();
		if (!isChatChannelId(id)) throw new TypeError("channel_unsupported");
		if (!patch || typeof patch !== "object" || Array.isArray(patch)) throw new TypeError("invalid_channel_config");
		const native = id === "ds-bot";
		const allowedKeys = new Set(native ? [
			"enabled",
			"createMeshBot",
			"meshBotName",
			"chatConfig"
		] : [
			"host",
			"enabled",
			"appId",
			"appSecret",
			"chatConfig",
			"commitName",
			"commitEmail"
		]);
		if (Object.keys(patch).some((key) => !allowedKeys.has(key))) throw new TypeError("invalid_channel_config");
		if (patch.enabled !== void 0 && typeof patch.enabled !== "boolean") throw new TypeError("invalid_channel_config");
		if (patch.createMeshBot !== void 0 && (patch.createMeshBot !== true || patch.enabled !== true || patch.chatConfig !== void 0)) throw new TypeError("invalid_channel_config");
		if (patch.meshBotName !== void 0 && !patch.createMeshBot) throw new TypeError("invalid_channel_config");
		const meshBotName = patch.meshBotName === void 0 ? "Mesh" : typeof patch.meshBotName === "string" ? patch.meshBotName.trim() : "";
		if (!meshBotName || meshBotName.length > 40 || /[@`\r\n]/.test(meshBotName) || [
			"all",
			"everyone",
			"所有人",
			"全体",
			"user",
			"you"
		].includes(meshBotName.toLowerCase())) throw new TypeError("invalid_mesh_bot_name");
		if (patch.host !== void 0 && typeof patch.host !== "string") throw new TypeError("invalid_channel_config");
		if (patch.appId !== void 0 && typeof patch.appId !== "string") throw new TypeError("invalid_channel_config");
		if (patch.appSecret !== void 0 && typeof patch.appSecret !== "string") throw new TypeError("invalid_channel_config");
		if (native && patch.enabled === false && patch.chatConfig === void 0) return chat.removeCredentials(id);
		const instance = instances.get(id);
		const existingRow = await db.channel.findById(id);
		const storedCreds = await resolveStoredCredentials(id);
		const nextHost = native ? null : normalizeOptionalHost(id, patch.host, existingRow?.host ?? null);
		const hostChanged = (existingRow?.host ?? null) !== nextHost;
		let probed;
		if (native && !storedCreds) {
			if (!patch.createMeshBot) throw new TypeError("channel_account_required");
			try {
				probed = await createMeshBot(meshBotName);
			} catch (error) {
				if (error instanceof ChannelError && error.code === "bot_name_taken") throw new TypeError("bot_name_taken");
				if (error instanceof ChannelError && (error.code === "not_logged_in" || error.code === "not_found")) throw new TypeError("channel_account_required");
				throw new Error("channel_save_failed");
			}
		}
		const updatingCreds = patch.appId !== void 0 || patch.appSecret !== void 0;
		const nextAppId = probed?.botId ?? patch.appId?.trim() ?? storedCreds?.appId ?? "";
		const nextAppSecret = patch.appSecret?.trim() ?? storedCreds?.appSecret ?? "";
		const hasEffectiveCreds = Boolean(nextAppId && (native || nextAppSecret));
		if (updatingCreds && (!hasEffectiveCreds || nextAppId.length > 512 || nextAppSecret.length > 2048 || /[\r\n]/.test(`${nextAppId}${nextAppSecret}`))) throw new TypeError("invalid_channel_token");
		if (!native && (updatingCreds || hostChanged && hasEffectiveCreds)) try {
			probed = await instance.driver.probe({
				appId: nextAppId,
				appSecret: nextAppSecret,
				...nextHost ? { domain: nextHost } : {}
			}, AbortSignal.timeout(15e3));
		} catch (error) {
			const message = error instanceof Error ? error.message.toLowerCase() : "";
			if (message.includes("auth") || message.includes("401") || message.includes("secret") || message.includes("invalid") || message.includes("99991663")) throw new Error("channel_auth_failed");
			throw new Error("channel_verification_failed");
		}
		const enabled = patch.enabled ?? (Boolean(probed) || Boolean(existingRow?.enabled));
		if (enabled && !hasEffectiveCreds) throw new TypeError("channel_account_required");
		const chatConfigPatch = patch.chatConfig;
		if (chatConfigPatch !== void 0) {
			if (!chatConfigPatch || typeof chatConfigPatch !== "object" || Array.isArray(chatConfigPatch)) throw new TypeError("invalid_chat_config");
			mergeChatConfigPatch(await loadStoredConfig(id), chatConfigPatch);
		}
		const backup = updatingCreds && !native ? await storeCredentialPair(id, nextAppId, nextAppSecret) : void 0;
		try {
			const existingAccount = await db.channelAccount.findById(`${id}:bot`);
			const providerId = probed?.botId ?? nextAppId;
			const botAccount = probed ? {
				name: probed.botName,
				avatar: probed.botAvatar ?? null,
				providerId: probed.botId
			} : !existingAccount && hasEffectiveCreds ? {
				name: instance.driver.name,
				avatar: null,
				providerId: nextAppId
			} : void 0;
			await db.channel.saveConfiguration(id, existingRow?.name ?? instance.driver.name, nextHost, enabled, {
				commitName: "",
				commitEmail: "",
				providerId,
				...native ? { meshBot: true } : {}
			}, botAccount, hostChanged);
			if (native && !enabled) await instance.stop();
			if (chatConfigPatch !== void 0) {
				const recordedChanges = [];
				await serializeConfigWrite(id, async () => {
					const key = await configStorageKey(id);
					const latestConfig = await loadStoredConfig(id, key);
					const mergedConfig = native ? sanitizeDsBotConfig(mergeChatConfigPatch(latestConfig, chatConfigPatch)) : mergeChatConfigPatch(latestConfig, chatConfigPatch);
					await storage.setItem(key, mergedConfig);
					const changeTime = now();
					if (!criteriaEqual(latestConfig.observer.criteria, mergedConfig.observer.criteria)) recordedChanges.push({
						id: randomUUID(),
						channelId: id,
						scope: "channel",
						actor: "human",
						reason: "通过渠道配置更新",
						at: changeTime,
						before: latestConfig.observer.criteria,
						after: mergedConfig.observer.criteria
					});
					const prevGroups = new Map(latestConfig.groups.map((group) => [group.chatId, group]));
					const nextGroups = new Map(mergedConfig.groups.map((group) => [group.chatId, group]));
					for (const chatIdKey of /* @__PURE__ */ new Set([...prevGroups.keys(), ...nextGroups.keys()])) {
						const before = prevGroups.get(chatIdKey)?.observerCriteria;
						const after = nextGroups.get(chatIdKey)?.observerCriteria;
						if (!criteriaEqual(before, after)) recordedChanges.push({
							id: randomUUID(),
							channelId: id,
							chatId: chatIdKey,
							scope: "group",
							actor: "human",
							reason: "通过渠道配置更新",
							at: changeTime,
							before: before ?? {},
							after: after ?? {}
						});
					}
				});
				for (const change of recordedChanges) await recordObserverCriteriaChange(id, change);
			}
		} catch (error) {
			if (backup && !native) await restoreCredentialPair(id, backup).catch(() => void 0);
			if (error instanceof TypeError) throw error;
			throw new Error("channel_save_failed");
		}
		if (!native || enabled) await instance.reconcile().catch(() => void 0);
		await accountLocks.get(id);
		return (await channel.list(id))[0];
	},
	deleteMeshBot(botId) {
		return channel.serialize(async () => {
			ensureBooted();
			const mesh = await channel.meshBot();
			if (!mesh.dsBotAvailable) throw new ChannelError("mesh_bot_unavailable");
			if (!mesh.hasCredential || mesh.appId !== botId) throw new ChannelError("mesh_bot_changed");
			await deleteMeshBot(botId);
			await instances.get("ds-bot").stop();
			await accountLocks.get("ds-bot");
			await db.channel.removeMeshBinding();
			return (await channel.list("ds-bot"))[0];
		});
	},
	async removeCredentials(id) {
		ensureBooted();
		if (!isChatChannelId(id)) throw new TypeError("channel_unsupported");
		const instance = instances.get(id);
		if (id === "ds-bot") {
			await db.channel.removeCredentials(id);
			await instance.stop();
			await accountLocks.get(id);
			return (await channel.list(id))[0];
		}
		await instance.stop();
		const creds = requireCredentials();
		const keys = credentialKeys(id);
		const [prevId, prevSecret] = await Promise.all([creds.resolve(keys.appId), creds.resolve(keys.appSecret)]);
		await creds.unset(keys.appId);
		await creds.unset(keys.appSecret);
		try {
			await db.channel.removeCredentials(id);
		} catch {
			await restoreCredentialPair(id, {
				previousAppId: prevId?.value,
				previousAppSecret: prevSecret?.value
			}).catch(() => void 0);
			throw new Error("channel_credentials_delete_failed");
		}
		if (id === "wechat") await wechatDriver.stateStore.clearSessionData().catch(() => void 0);
		return (await channel.list(id))[0];
	},
	async startAuth(id) {
		ensureBooted();
		if (id !== "qq" && id !== "wechat") throw new TypeError("channel_unsupported");
		const existing = activeAuthByChannel.get(id);
		if (existing) cancelAuthSession(existing);
		pruneAuthSessions();
		const ctx = getServerContext(server);
		const session = {
			view: {
				id: randomUUID(),
				channelId: id,
				status: "pending",
				output: id === "wechat" ? "正在生成微信扫码登录二维码…" : "Generating QQ Bot QR code..."
			},
			controller: new AbortController()
		};
		const disposeEffect = ctx.effect(() => () => cancelAuthSession(session), "supermesh:chat:auth");
		authById.set(session.view.id, session);
		activeAuthByChannel.set(id, session);
		let settleFirstEvent = null;
		const firstEventReady = new Promise((resolve) => {
			settleFirstEvent = resolve;
		});
		const finishSession = () => {
			session.finishedAt ??= Date.now();
			if (activeAuthByChannel.get(id) === session) activeAuthByChannel.delete(id);
			disposeEffect();
			settleFirstEvent?.();
		};
		if (id === "wechat") session.stopQr = startWechatQrBind({
			onQr: ({ qrUrl, qrCodeDataUrl }) => {
				if (session.controller.signal.aborted || session.view.status !== "pending") return;
				session.view = {
					...session.view,
					qrUrl,
					qrCodeDataUrl,
					qrStatus: "wait",
					output: "请使用微信扫描二维码登录。"
				};
				settleFirstEvent?.();
			},
			onScanned: () => {
				if (session.controller.signal.aborted || session.view.status !== "pending") return;
				session.view = {
					...session.view,
					qrStatus: "scanned",
					output: "已扫码，请在手机微信中确认登录。"
				};
				settleFirstEvent?.();
			},
			onExpired: () => {
				if (session.controller.signal.aborted || session.view.status !== "pending") return;
				session.view = {
					...session.view,
					qrStatus: "wait",
					output: "二维码已过期，正在刷新二维码…"
				};
			},
			onSuccess: (creds) => {
				if (session.controller.signal.aborted) return;
				(async () => {
					try {
						const accountId = creds.accountId.trim();
						const token = creds.token.trim();
						const host = normalizeOptionalHost("wechat", creds.baseUrl, null);
						await storeCredentialPair("wechat", accountId, token);
						await wechatDriver.stateStore.resetForRelogin().catch(() => void 0);
						const instance = instances.get("wechat");
						const profile = await instance.driver.probe({
							appId: accountId,
							appSecret: token,
							...host ? { domain: host } : {}
						}, AbortSignal.timeout(15e3)).catch(() => ({
							botId: accountId,
							botName: "微信 ClawBot",
							botAvatar: null
						}));
						await db.channel.saveConfiguration("wechat", "微信", host, true, {
							commitName: "",
							commitEmail: "",
							providerId: profile.botId
						}, {
							name: profile.botName,
							avatar: profile.botAvatar ?? null,
							providerId: profile.botId
						});
						await instance.reconcile().catch(() => void 0);
						session.view = {
							...session.view,
							status: "succeeded",
							output: "微信已登录并连接。",
							account: { login: profile.botName }
						};
					} catch (error) {
						const message = error instanceof Error ? error.message : "qr_save_failed";
						session.view = {
							...session.view,
							status: "failed",
							error: message,
							output: `微信登录保存失败：${message}`
						};
					} finally {
						finishSession();
					}
				})();
			},
			onFailure: (error) => {
				if (session.controller.signal.aborted || session.view.status !== "pending") return;
				session.view = {
					...session.view,
					status: "failed",
					error: error.message || "qr_bind_failed",
					output: error.message === "qr_expired" ? "二维码多次过期，请重新生成二维码。" : error.message || "微信扫码登录失败。"
				};
				finishSession();
			}
		}, { signal: session.controller.signal });
		else session.stopQr = startQqQrBind({
			onQr: ({ qrUrl, qrCodeDataUrl }) => {
				if (session.controller.signal.aborted || session.view.status !== "pending") return;
				session.view = {
					...session.view,
					qrUrl,
					qrCodeDataUrl,
					output: "Scan the QR code with mobile QQ to bind the bot."
				};
				settleFirstEvent?.();
			},
			onSuccess: (creds) => {
				if (session.controller.signal.aborted) return;
				(async () => {
					try {
						const appId = creds.appId.trim();
						const appSecret = creds.appSecret.trim();
						await storeCredentialPair("qq", appId, appSecret);
						const instance = instances.get("qq");
						const profile = await instance.driver.probe({
							appId,
							appSecret
						}, AbortSignal.timeout(15e3)).catch(() => ({
							botId: appId,
							botName: "QQ Bot",
							botAvatar: null
						}));
						await db.channel.saveConfiguration("qq", "QQ", null, true, {
							commitName: "",
							commitEmail: "",
							providerId: profile.botId
						}, {
							name: profile.botName,
							avatar: profile.botAvatar ?? null,
							providerId: profile.botId
						});
						await instance.reconcile().catch(() => void 0);
						session.view = {
							...session.view,
							status: "succeeded",
							output: "QQ Bot bound and connected.",
							account: { login: profile.botName }
						};
					} catch (error) {
						const message = error instanceof Error ? error.message : "qr_save_failed";
						session.view = {
							...session.view,
							status: "failed",
							error: message,
							output: `QQ Bot binding failed: ${message}`
						};
					} finally {
						finishSession();
					}
				})();
			},
			onExpired: () => {
				if (session.controller.signal.aborted || session.view.status !== "pending") return;
				session.view = {
					...session.view,
					status: "failed",
					error: "qr_expired",
					output: "QR code expired. Please generate a new QR code."
				};
				finishSession();
			},
			onFailure: (error) => {
				if (session.controller.signal.aborted || session.view.status !== "pending") return;
				session.view = {
					...session.view,
					status: "failed",
					error: error.message || "qr_bind_failed",
					output: error.message || "QR code binding failed."
				};
				finishSession();
			}
		}, session.controller.signal);
		await Promise.race([firstEventReady, new Promise((resolve) => setTimeout(resolve, INITIAL_QR_WAIT_MS))]);
		return snapshotAuth(session);
	},
	lookupAuth(id, authId) {
		pruneAuthSessions();
		const session = authById.get(authId);
		return session?.view.channelId === id ? snapshotAuth(session) : null;
	},
	async cancelAuth(id) {
		if (!isChatChannelId(id)) throw new TypeError("channel_unsupported");
		const session = activeAuthByChannel.get(id);
		if (session) cancelAuthSession(session);
	}
});
// src/utils/git-identity.ts
/**
* 平台按邮箱归属提交，名字只影响显示。用账号的 noreply 地址才能让 bot 的提交记在 bot 名下。
* GitHub：`<id>+<login>@users.noreply.github.com`；GitLab：`<username>@users.noreply.<host>`。
*/
function noreplyEmail(kind, login, providerId, host) {
	const name = login.trim();
	if (!name) return "";
	if (kind === "github") {
		const id = providerId.trim();
		return /^\d+$/.test(id) ? `${id}+${name}@users.noreply.github.com` : "";
	}
	try {
		return `${name}@users.noreply.${new URL(host).host}`;
	} catch {
		return "";
	}
}
// src/service/channel.ts
const presets$1 = [
	{
		id: "github",
		name: "GitHub"
	},
	{
		id: "gitlab",
		name: "GitLab"
	},
	{
		id: "feishu",
		name: "飞书"
	},
	{
		id: "qq",
		name: "QQ"
	},
	{
		id: "wechat",
		name: "微信"
	},
	{
		id: "ds-bot",
		name: "DS Bot"
	}
];
let writing$1 = Promise.resolve();
const channel = defineService({
	async list(only) {
		const [rows, accounts] = await Promise.all([db.channel.listAll(), db.channelAccount.listAll()]);
		const selected = only ? presets$1.filter((item) => item.id === only) : presets$1;
		return Promise.all(selected.map(async (preset) => {
			const row = rows.find((item) => item.id === preset.id);
			const members = accounts.filter((account) => account.channelId === preset.id).map(({ id, channelId, role, name, avatar, status, createdAt }) => ({
				id,
				channelId,
				role,
				name,
				avatar,
				status,
				createdAt
			}));
			if (isChatChannelId(preset.id)) {
				const native = preset.id === "ds-bot";
				const mesh = native ? await channel.meshBot() : void 0;
				const [credSummary, chatConfig, stored, rejected] = await Promise.all([
					mesh ?? chat.getCredentialsSummary(preset.id),
					chat.loadConfig(preset.id).catch(() => normalizeChatConfig(null)),
					native ? void 0 : db.sourceState.find(preset.id, "configuration"),
					db.triggerDisposition.latestRejected(preset.id)
				]);
				const driverStatus = chat.statusOf(preset.id);
				const driver = getChatDriver(preset.id);
				const enabled = Boolean(row?.enabled) && (!mesh || mesh.hasCredential);
				const configured = mesh?.configured ?? (credSummary.hasCredential || members.length > 0 || Boolean(stored));
				const metadata = readMetadata(stored?.value);
				const isOnline = driverStatus.status === "connected" || !native && members.some((account) => account.role === "bot" && account.status === "online");
				const lastDrop = await dropOf(preset.id, rejected);
				const chatAccounts = mesh ? members.filter((member) => mesh.hasCredential && member.role === "bot").map((member) => ({
					...member,
					name: mesh.botName ?? member.name
				})) : members;
				const meshRoomList = mesh?.dsBotAvailable && mesh.appId ? listMeshRooms(mesh.appId) : void 0;
				const workspaceDirectories = meshRoomList?.length ? getServerContext(server).workspaceRegistry.list().map((item) => item.path) : [];
				const meshRooms = meshRoomList ? (await Promise.all(meshRoomList.map(async (room) => meshRoomProject(room.chatId, resolveGroupPolicy(chatConfig, room.chatId).defaultProjectId, workspaceDirectories)))).flatMap((room) => room ? [room] : []) : void 0;
				return {
					id: preset.id,
					kind: preset.id,
					category: "chat",
					name: row?.name ?? preset.name,
					host: row?.host ?? null,
					enabled,
					createdAt: row?.createdAt ?? "",
					accounts: chatAccounts,
					configured,
					supported: true,
					hasCredential: credSummary.hasCredential,
					status: !configured || mesh && !mesh.hasCredential ? "unconfigured" : !enabled ? "disabled" : isOnline ? "online" : "offline",
					commitName: metadata.commitName,
					commitEmail: metadata.commitEmail,
					commitEmailSuggestion: "",
					providerId: native ? credSummary.appId : metadata.providerId || driverStatus.botId || credSummary.appId,
					lastDrop: mesh && lastDrop?.senderId !== `ds-bot:${mesh.appId}:user` && !lastDrop?.senderId?.startsWith(`ds-bot:${mesh.appId}:bot:`) ? null : lastDrop,
					capabilities: driver ? listDriverCapabilities(driver) : [],
					appId: credSummary.appId,
					...mesh ? { dsBotAvailable: mesh.dsBotAvailable } : {},
					...meshRooms ? { meshRooms } : {},
					chatConfig,
					connectionStatus: mesh && !enabled ? "disconnected" : driverStatus.status,
					connectionError: mesh && !enabled ? null : driverStatus.lastError ?? null
				};
			}
			const forgeId = preset.id;
			const [hasCredential, stored, rejected] = await Promise.all([
				credentials().resolve(ref(forgeId)).then(async (current) => Boolean(current?.value?.trim() || (await credentials().resolve(legacyRef(forgeId)))?.value?.trim())),
				db.sourceState.find(forgeId, "configuration"),
				db.triggerDisposition.latestRejected(forgeId)
			]);
			const enabled = Boolean(row?.enabled);
			const configured = hasCredential || members.length > 0 || Boolean(stored);
			const metadata = readMetadata(stored?.value);
			const bot = members.find((account) => account.role === "bot");
			const suggestion = bot ? noreplyEmail(preset.id, bot.name, metadata.providerId, row?.host ?? (preset.id === "gitlab" ? "https://gitlab.com" : "https://github.com")) : "";
			return {
				id: preset.id,
				kind: preset.id,
				category: "forge",
				name: row?.name ?? preset.name,
				host: row?.host ?? (preset.id === "gitlab" ? "https://gitlab.com" : null),
				enabled,
				createdAt: row?.createdAt ?? "",
				accounts: members,
				configured,
				supported: true,
				hasCredential,
				status: !configured ? "unconfigured" : !enabled ? "disabled" : members.some((account) => account.role === "bot" && account.status === "online") ? "online" : "offline",
				commitName: metadata.commitName,
				commitEmail: metadata.commitEmail,
				commitEmailSuggestion: suggestion,
				providerId: metadata.providerId,
				lastDrop: await dropOf(forgeId, rejected)
			};
		}));
	},
	async meshBot() {
		const metadata = readMetadata((await db.sourceState.find("ds-bot", "configuration"))?.value);
		const providerId = metadata.meshBot ? metadata.providerId : "";
		const dsBotAvailable = isDsBotAvailable();
		const bot = providerId && dsBotAvailable ? listDsBots().find((item) => item.botId === providerId) : void 0;
		const appId = dsBotAvailable ? bot?.botId ?? "" : providerId;
		return {
			configured: Boolean(providerId),
			dsBotAvailable,
			appId,
			hasCredential: Boolean(appId),
			botName: bot?.botName
		};
	},
	serialize(action) {
		const operation = writing$1.then(action);
		writing$1 = operation.then(() => void 0, () => void 0);
		return operation;
	},
	connection(kind) {
		return channel.serialize(async () => {
			const row = await db.channel.findById(kind);
			const token = isChatChannelId(kind) ? void 0 : await channel.resolveCredential(kind);
			return Object.freeze({
				host: row?.host ?? (kind === "gitlab" ? "https://gitlab.com" : null),
				token,
				enabled: Boolean(row?.enabled)
			});
		});
	},
	async resolveCredential(kind) {
		if (isChatChannelId(kind)) return void 0;
		const stored = await credentials().resolve(ref(kind));
		if (stored?.value?.trim()) return stored.value;
		return (await credentials().resolve(legacyRef(kind)))?.value;
	},
	async storeCredential(kind, token) {
		const previous = await credentials().resolve(ref(kind));
		await credentials().set(ref(kind), token);
		return previous?.value;
	},
	async clearCredential(kind) {
		const previous = await credentials().resolve(ref(kind));
		await credentials().unset(ref(kind));
		return previous?.value;
	}
});
function credentials() {
	return getServerContext(server).credentials;
}
function ref(kind) {
	return credentialRef(kind === "github" ? "SUPERMESH_GITHUB_TOKEN" : "SUPERMESH_GITLAB_TOKEN");
}
function legacyRef(kind) {
	return credentialRef(kind === "github" ? "NEXUS_GITHUB_TOKEN" : "NEXUS_GITLAB_TOKEN");
}
function readMetadata(raw) {
	if (!raw) return {
		commitName: "",
		commitEmail: "",
		providerId: ""
	};
	const value = JSON.parse(raw);
	if (!value || typeof value !== "object" || !("commitName" in value) || !("commitEmail" in value) || typeof value.commitName !== "string" || typeof value.commitEmail !== "string" || "providerId" in value && value.providerId !== void 0 && typeof value.providerId !== "string") throw new Error("invalid_channel_metadata");
	return {
		commitName: value.commitName,
		commitEmail: value.commitEmail,
		providerId: "providerId" in value && typeof value.providerId === "string" ? value.providerId : "",
		meshBot: "meshBot" in value && value.meshBot === true
	};
}
async function dropOf(channelId, rejected) {
	if (!rejected) return null;
	let senderId;
	if (isChatChannelId(channelId)) {
		const meta = await db.sourceState.find(channelId, `trigger_meta:${rejected.triggerId}`);
		if (meta) try {
			const parsed = JSON.parse(meta.value);
			if (parsed && typeof parsed === "object" && "senderId" in parsed && typeof parsed.senderId === "string" && parsed.senderId.trim()) senderId = parsed.senderId.trim();
		} catch {}
	}
	return {
		reason: rejected.outcome,
		actor: rejected.actorName?.trim() || "unknown",
		...senderId ? { senderId } : {},
		at: rejected.at
	};
}
// src/channel/_shared/repository-answers.ts
function repositoryQuestion(message, login) {
	return `${message}\n\n请在本话题评论开头 @${login} 直接回答。${questionReplyHint}`;
}
function repositoryReplies(body, login) {
	const direct = new RegExp(`^ {0,3}@${escapeRegex$1(login)}(?=[\\s:：,，]|$)[\\s:：,，]*`, "i").exec(body);
	const content = direct ? body.slice(direct[0].length).trim() : body;
	const replies = [];
	for (const line of answerLines(content)) {
		if (!/^answer(?:[ \t:：]|$)/i.test(line)) continue;
		const rest = line.slice(6).trim();
		const explicit = /^(?:\[([\w:-]+)\]|([\w-]+))\s*[:：]/u.exec(rest);
		if (explicit) {
			replies.push({
				id: explicit[1] ?? explicit[2],
				text: rest.slice(explicit[0].length).trim()
			});
			continue;
		}
		if (!rest.startsWith("[")) replies.push({ text: rest.replace(/^[:：]/, "").trim() });
	}
	if (!replies.length && direct && content && !/^answer(?:[ \t:：]|$)|^(?:>|```|~~~)/i.test(content)) replies.push({ text: content });
	return replies.filter((reply) => reply.text);
}
function repositoryAnswers(replies, pending) {
	const answers = /* @__PURE__ */ new Map();
	const conflicts = /* @__PURE__ */ new Set();
	for (const reply of replies) {
		const resolved = reply.id ? {
			ask: pending.find((ask) => ask.id === reply.id),
			answer: reply.text
		} : resolveQuestionReply(reply.text, pending);
		if (!resolved?.ask) continue;
		const id = resolved.ask.id;
		if (answers.has(id) && answers.get(id) !== resolved.answer) conflicts.add(id);
		answers.set(id, resolved.answer);
	}
	for (const id of conflicts) answers.delete(id);
	return answers;
}
// src/utils/authorization.ts
function summarizeAuthorization(rows) {
	const history = [...rows].sort((left, right) => left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id));
	const current = [...history].reverse().find((row) => row.recheckResult === null) ?? null;
	const latestRecheck = !current ? null : [...history].reverse().find((row) => row.recheckResult !== null && row.createdAt >= current.createdAt) ?? null;
	if (!current || !latestRecheck) return {
		current,
		latestRecheck: null,
		state: "pending",
		reason: null,
		history
	};
	const result = latestRecheck.recheckResult;
	return {
		current,
		latestRecheck,
		state: result === "allowed" ? "allowed" : "denied",
		reason: result === "allowed" ? null : latestRecheck.recheckReason,
		history
	};
}
function parseAuthorizationScope(value) {
	try {
		const parsed = JSON.parse(value);
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
		const src = parsed;
		if (typeof src.projectId !== "string" || !Array.isArray(src.threadIds) || !src.threadIds.every((id) => typeof id === "string")) return null;
		return {
			projectId: src.projectId,
			threadIds: src.threadIds,
			...src.chatScope === "group" || src.chatScope === "direct" ? { chatScope: src.chatScope } : {},
			...typeof src.chatId === "string" && src.chatId ? { chatId: src.chatId } : {}
		};
	} catch {
		return null;
	}
}
// src/service/authorization.ts
const CLOSED_STATUS$1 = [
	"done",
	"completed",
	"cancelled"
];
const REASON_LABELS = {
	administrator_removed: "管理员身份已被移除",
	permission_denied: "当前渠道权限不足",
	group_disabled: "来源群已停用或权限降级",
	inference_disabled: "自动推断已关闭或不再允许",
	approval_invalid: "审批确认已失效",
	trigger_missing: "来源触发已不存在",
	actor_mismatch: "来源发送者身份不匹配",
	source_unlinked: "来源话题已解除关联"
};
function authorizationReasonLabel(reason) {
	return reason && reason in REASON_LABELS ? REASON_LABELS[reason] : "授权已失效";
}
function authorizationDenialMessage(ticketId, reason) {
	return `工单 ${ticketId} 授权复核未通过：${authorizationReasonLabel(reason)}。请在工单详情页点击「重新确认授权」，或由对应渠道管理员重新确认后再继续。`;
}
function canonical(value) {
	if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
	if (value && typeof value === "object") {
		const record = value;
		return `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`).join(",")}}`;
	}
	return JSON.stringify(value);
}
function sha256(value) {
	return createHash("sha256").update(canonical(value)).digest("hex");
}
async function loadChatConfig(channelId) {
	return chat.loadConfig(channelId).catch(() => normalizeChatConfig(null));
}
async function triggerMeta(channelId, triggerId) {
	const row = await db.sourceState.find(channelId, `trigger_meta:${triggerId}`);
	if (!row) return void 0;
	try {
		const parsed = JSON.parse(row.value);
		return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : void 0;
	} catch {
		return;
	}
}
async function isMeshBotSender(channelId, userId) {
	return channelId === "ds-bot" && /^ds-bot:[^:\s]+:bot:/i.test(userId.trim());
}
async function chatAdminsFor(channelId, senderId) {
	if (channelId === "ds-bot" && senderId) {
		if (await isMeshBotSender(channelId, senderId)) return [];
		const { appId } = await channel.meshBot();
		if (appId && senderId === `ds-bot:${appId}:user`) return [senderId];
	}
	return administrator.identities(channelId);
}
async function effectiveTicketPolicy(channelId, threadId) {
	const config = await loadChatConfig(channelId);
	const { scope, chatId } = extractChatScopeAndId(channelId, threadId);
	if (scope === "direct") return "auto_create";
	return resolveGroupPolicy(config, chatId).passiveTicketPolicy;
}
async function actorIsAdmin(trigger, scope) {
	if (!trigger.human) return false;
	const channelId = trigger.channelId;
	if (!isChatChannelId(channelId)) return administrator.isAdministrator(channelId, trigger.actorName);
	const sender = (await triggerMeta(channelId, trigger.id))?.senderId ?? trigger.actorName ?? "";
	if (!sender) return false;
	const config = await loadChatConfig(channelId);
	const administrators = await chatAdminsFor(channelId, sender);
	if ((scope.chatScope ?? "group") === "group" && scope.chatId && !isGroupListened(config, scope.chatId)) return false;
	return checkUserAccess(config, sender, administrators, channelId).isAdmin;
}
async function policyDigest(channelId, scope) {
	const settings = await setting.load();
	const admins = (await administrator.identities(channelId)).sort();
	if (!isChatChannelId(channelId)) return sha256({
		version: 1,
		inferred: settings.inferred,
		admins
	});
	const config = await loadChatConfig(channelId);
	const chatId = scope.chatId ?? "";
	const group = chatId ? resolveGroupPolicy(config, chatId) : null;
	return sha256({
		version: 1,
		inferred: settings.inferred,
		admins,
		channelId,
		chatScope: scope.chatScope ?? null,
		chatId: chatId || null,
		directEnabled: config.directEnabled,
		publicGroupChatEnabled: config.publicGroupChatEnabled,
		passiveGroupEnabled: config.passiveGroupEnabled,
		passiveTicketPolicy: config.passiveTicketPolicy,
		groupListenMode: config.groupListenMode,
		groupListened: chatId && (scope.chatScope ?? "group") === "group" ? isGroupListened(config, chatId) : null,
		effective: group ? {
			directEnabled: group.directEnabled,
			publicGroupChatEnabled: group.publicGroupChatEnabled,
			passiveGroupEnabled: group.passiveGroupEnabled,
			passiveTicketPolicy: group.passiveTicketPolicy
		} : null,
		allowUsers: [...config.access.allowUsers].map((value) => value.toLowerCase()).sort(),
		denyUsers: [...config.access.denyUsers].map((value) => value.toLowerCase()).sort(),
		bindings: (config.access.bindings ?? []).map((binding) => ({
			account: binding.account.toLowerCase(),
			userIds: binding.userIds.map((value) => value.toLowerCase()).sort()
		})).sort((left, right) => left.account.localeCompare(right.account))
	});
}
async function scopeFor(ticketId, channelId, threadId, chatScope, chatId) {
	const links = await db.ticketThread.listByTicket(ticketId);
	const ticket = await db.ticket.findById(ticketId);
	const threadIds = [...new Set(links.map((link) => link.threadId))].sort();
	if (!isChatChannelId(channelId) || chatScope && chatId) return {
		projectId: ticket?.projectId ?? "",
		threadIds,
		...chatScope ? { chatScope } : {},
		...chatId ? { chatId } : {}
	};
	const thread = threadId ? await db.thread.findById(threadId) : void 0;
	if (!thread) return {
		projectId: ticket?.projectId ?? "",
		threadIds
	};
	const extracted = extractChatScopeAndId(channelId, thread.refId);
	return {
		projectId: ticket?.projectId ?? "",
		threadIds,
		chatScope: extracted.scope,
		chatId: extracted.chatId
	};
}
async function prepareGrant(input) {
	const trigger = input.triggerId ? await db.trigger.findById(input.triggerId) : void 0;
	const threadId = input.threadId ?? trigger?.threadId ?? input.threadIds[0] ?? null;
	const meta = trigger && isChatChannelId(input.channelId) ? await triggerMeta(input.channelId, trigger.id) : void 0;
	let chatScope;
	let chatId;
	if (isChatChannelId(input.channelId)) {
		chatScope = meta?.scope;
		chatId = meta?.chatId;
		if ((!chatScope || !chatId) && threadId) {
			const thread = await db.thread.findById(threadId);
			if (thread) {
				const extracted = extractChatScopeAndId(input.channelId, thread.refId);
				chatScope ??= extracted.scope;
				chatId ??= extracted.chatId;
			}
		}
	}
	let actorName = input.actorName ?? trigger?.actorName ?? null;
	let actorId = input.actorId;
	if (actorId === void 0) actorId = isChatChannelId(input.channelId) ? meta?.senderId ?? trigger?.actorName ?? null : trigger?.actorName ?? null;
	actorName = actorName?.trim() || null;
	actorId = actorId?.trim().toLowerCase() || null;
	const scope = {
		projectId: input.projectId,
		threadIds: [...new Set(input.threadIds)].sort(),
		...chatScope ? { chatScope } : {},
		...chatId ? { chatId } : {}
	};
	return {
		channelId: input.channelId,
		triggerId: trigger?.id ?? input.triggerId ?? null,
		threadId,
		actorName,
		actorId,
		basis: input.basis,
		scope: JSON.stringify(scope),
		policyDigest: await policyDigest(input.channelId, scope)
	};
}
async function resolvedScope(grant) {
	const fallback = await scopeFor(grant.ticketId, grant.channelId, grant.threadId);
	const parsed = parseAuthorizationScope(grant.scope) ?? fallback;
	if (!isChatChannelId(grant.channelId) || parsed.chatScope && parsed.chatId) return parsed;
	const threadId = grant.threadId ?? parsed.threadIds[0];
	const thread = threadId ? await db.thread.findById(threadId) : void 0;
	if (!thread) return parsed;
	const extracted = extractChatScopeAndId(grant.channelId, thread.refId);
	return {
		projectId: parsed.projectId,
		threadIds: parsed.threadIds,
		chatScope: parsed.chatScope ?? extracted.scope,
		chatId: parsed.chatId ?? extracted.chatId
	};
}
async function nextAt(ticketId) {
	const latest = await db.ticketAuthorization.latest(ticketId);
	return new Date(Math.max(Date.now(), latest ? Date.parse(latest.createdAt) + 1 : 0)).toISOString();
}
async function appendGrant(ticketId, prepared) {
	return db.ticketAuthorization.append({
		id: randomUUID(),
		ticketId,
		...prepared,
		createdAt: await nextAt(ticketId),
		recheckedAt: null,
		recheckResult: null,
		recheckReason: null,
		revokedAt: null
	});
}
async function evaluateChatAdmin(channelId, actorId, scope) {
	const config = await loadChatConfig(channelId);
	if ((scope.chatScope ?? "group") === "group" && scope.chatId && !isGroupListened(config, scope.chatId)) return "group_disabled";
	if (isPrivateChatChannel(channelId)) return null;
	const sender = actorId ?? "";
	if (!sender) return "actor_mismatch";
	const decision = checkUserAccess(config, sender, await chatAdminsFor(channelId, sender), channelId);
	if (decision.denied) return "permission_denied";
	if (!decision.isAdmin) return "administrator_removed";
	return null;
}
async function evaluateChatInferred(channelId, grant, scope) {
	const config = await loadChatConfig(channelId);
	if ((scope.chatScope ?? "group") === "group" && scope.chatId && !isGroupListened(config, scope.chatId)) return "group_disabled";
	if (!isPrivateChatChannel(channelId)) {
		const sender = grant.actorId ?? "";
		if (!sender) return "actor_mismatch";
		const administrators = await chatAdminsFor(channelId, sender);
		const access = evaluateChatAccess(config, {
			channelId,
			userId: sender,
			scope: scope.chatScope ?? "group",
			chatId: scope.chatId,
			administrators
		});
		if (!access.allowed) {
			const group = scope.chatId ? resolveGroupPolicy(config, scope.chatId) : config;
			if ((scope.chatScope ?? "group") === "group" && !group.publicGroupChatEnabled && !access.denied) return "group_disabled";
			return "permission_denied";
		}
	}
	return (scope.chatScope === "direct" ? "auto_create" : await effectiveTicketPolicy(channelId, grant.threadId ?? scope.chatId ?? "")) === "auto_create" ? null : "inference_disabled";
}
async function evaluateGrant(grant, ticket, scope) {
	if (grant.basis === "manual" || grant.basis === "self") return { allowed: true };
	const channelId = grant.channelId;
	if (grant.basis === "approval") {
		const actorId = grant.actorId ?? (grant.actorName === "web" ? "web" : null);
		if (!actorId || actorId === "web" || actorId === "owner") return { allowed: true };
		if (isChatChannelId(channelId)) {
			const denied = await evaluateChatAdmin(channelId, actorId, scope);
			return denied ? {
				allowed: false,
				reason: denied
			} : { allowed: true };
		}
		return await administrator.isAdministrator(channelId, actorId) ? { allowed: true } : {
			allowed: false,
			reason: "administrator_removed"
		};
	}
	if (grant.basis === "inferred") {
		if (isChatChannelId(channelId)) {
			const denied = await evaluateChatInferred(channelId, grant, scope);
			return denied ? {
				allowed: false,
				reason: denied
			} : { allowed: true };
		}
		return (await setting.load()).inferred === "auto" ? { allowed: true } : {
			allowed: false,
			reason: "inference_disabled"
		};
	}
	const trigger = grant.triggerId ? await db.trigger.findById(grant.triggerId) : void 0;
	if (!trigger) return {
		allowed: false,
		reason: "trigger_missing"
	};
	if (!trigger.human) return {
		allowed: false,
		reason: "actor_mismatch"
	};
	if (grant.basis === "subscribed_follow" && !(await db.ticketThread.listByTicket(ticket.id)).some((link) => link.threadId === trigger.threadId)) return {
		allowed: false,
		reason: "source_unlinked"
	};
	if (isChatChannelId(channelId)) {
		let sender = grant.actorId;
		if (sender) {
			const meta = await triggerMeta(channelId, trigger.id);
			if (meta?.senderId && meta.senderId.toLowerCase() !== sender.toLowerCase()) return {
				allowed: false,
				reason: "actor_mismatch"
			};
		} else sender = (await triggerMeta(channelId, trigger.id))?.senderId ?? trigger.actorName?.toLowerCase() ?? null;
		const denied = await evaluateChatAdmin(channelId, sender, scope);
		return denied ? {
			allowed: false,
			reason: denied
		} : { allowed: true };
	}
	const identity = grant.actorId ?? grant.actorName;
	if (!identity) return {
		allowed: false,
		reason: "actor_mismatch"
	};
	return await administrator.isAdministrator(channelId, identity) ? { allowed: true } : {
		allowed: false,
		reason: "administrator_removed"
	};
}
async function appendRecheck(grant, verdict, digest) {
	const at = await nextAt(grant.ticketId);
	return db.ticketAuthorization.append({
		id: randomUUID(),
		ticketId: grant.ticketId,
		channelId: grant.channelId,
		triggerId: grant.triggerId,
		threadId: grant.threadId,
		actorName: grant.actorName,
		actorId: grant.actorId,
		basis: grant.basis,
		scope: grant.scope,
		policyDigest: digest,
		createdAt: at,
		recheckedAt: at,
		recheckResult: verdict.allowed ? "allowed" : "denied",
		recheckReason: verdict.allowed ? null : verdict.reason,
		revokedAt: verdict.allowed ? null : at
	});
}
async function synthesizeLegacyGrant(ticket) {
	const links = await db.ticketThread.listByTicket(ticket.id);
	const threadIds = links.map((link) => link.threadId);
	const thread = links.length ? await db.thread.findById(links[0].threadId) : void 0;
	const trigger = thread ? await db.trigger.findLatestByThread(thread.id) : void 0;
	if (!trigger) return appendGrant(ticket.id, await prepareGrant({
		channelId: ticket.channelId,
		basis: "manual",
		projectId: ticket.projectId,
		threadIds,
		threadId: links[0]?.threadId ?? null,
		triggerId: null,
		actorName: null,
		actorId: null
	}));
	const prepared = await prepareGrant({
		channelId: trigger.channelId,
		basis: "inferred",
		projectId: ticket.projectId,
		threadIds: threadIds.length ? threadIds : [trigger.threadId],
		triggerId: trigger.id,
		threadId: trigger.threadId,
		actorName: trigger.actorName
	});
	const scope = parseAuthorizationScope(prepared.scope);
	const bots = await db.channelAccount.findByChannel(trigger.channelId);
	const actor = (trigger.actorName ?? "").toLowerCase();
	const self = actor !== "" && bots.some((account) => account.role === "bot" && account.name.toLowerCase() === actor);
	const followers = await db.ticketThread.listFollowers(trigger.threadId);
	const subscribed = trigger.ref !== "passive_batch" && followers.some((row) => !CLOSED_STATUS$1.includes(row.status));
	let basis = "inferred";
	if (self) basis = "self";
	else if (await actorIsAdmin(trigger, scope)) basis = trigger.mentioned ? "admin_mention" : subscribed ? "subscribed_follow" : "inferred";
	return appendGrant(ticket.id, {
		...prepared,
		basis
	});
}
const authorization = defineService({
	prepareGrant,
	async recheck(ticketId, options = {}) {
		const ticket = await db.ticket.findById(ticketId);
		if (!ticket) throw new Error("工单不存在");
		let grant = await db.ticketAuthorization.latestGrant(ticketId);
		if (!grant) grant = await synthesizeLegacyGrant(ticket);
		const scope = await resolvedScope(grant);
		const digest = await policyDigest(grant.channelId, scope);
		const latest = await db.ticketAuthorization.latest(ticketId);
		if (options.dedupe && latest && latest.id !== grant.id && latest.recheckResult && latest.createdAt >= grant.createdAt && latest.policyDigest === digest) return {
			allowed: latest.recheckResult === "allowed",
			reason: latest.recheckResult === "denied" ? latest.recheckReason : null,
			ticketId,
			grant,
			recheck: latest,
			recorded: false
		};
		const verdict = await evaluateGrant(grant, ticket, scope);
		const recheck = await appendRecheck(grant, verdict, digest);
		return {
			allowed: verdict.allowed,
			reason: verdict.allowed ? null : verdict.reason,
			ticketId,
			grant,
			recheck,
			recorded: true
		};
	},
	async confirm(ticketId, actorName = "owner") {
		const ticket = await db.ticket.findById(ticketId);
		if (!ticket) throw new Error("工单不存在");
		if (CLOSED_STATUS$1.includes(ticket.status)) throw new Error("工单已结束");
		const links = await db.ticketThread.listByTicket(ticketId);
		const grant = await appendGrant(ticketId, await prepareGrant({
			channelId: ticket.channelId,
			basis: "manual",
			projectId: ticket.projectId,
			threadIds: links.map((link) => link.threadId),
			threadId: links[0]?.threadId ?? null,
			triggerId: null,
			actorName,
			actorId: "owner"
		}));
		const scope = await resolvedScope(grant);
		return {
			grant,
			recheck: await appendRecheck(grant, { allowed: true }, await policyDigest(grant.channelId, scope))
		};
	},
	async list(ticketId) {
		return db.ticketAuthorization.listByTicket(ticketId);
	},
	async notifyDenied(ticketId, decision) {
		if (decision.allowed) return;
		const ticket = await db.ticket.findById(ticketId);
		if (!ticket || CLOSED_STATUS$1.includes(ticket.status)) return;
		await db.inbox.enqueue({
			id: `supermesh:authorization-denied:${decision.recheck.id}`,
			type: "manager",
			projectId: ticket.projectId,
			origin: "system",
			kind: "notice",
			ticketId: ticket.id,
			title: "授权复核未通过",
			message: authorizationDenialMessage(ticket.id, decision.reason)
		}).catch(() => void 0);
	}
});
// src/utils/disposition.ts
const ADMISSION_REASONS = {
	self_actor: "我方账号发出的消息不作为外部触发",
	bot_actor: "机器人消息只作上下文，不唤醒代理",
	bot_message: "机器人消息只作上下文，不唤醒代理",
	historical: "早于采集基线的历史消息，已跳过",
	not_administrator: "发送者不在管理员名单中；请由管理员发起，或将其加入管理员名单",
	ignored_thread: "话题已忽略且未重新 @ 提及；如需处理，请重新 @ 提及",
	not_mentioned: "未 @ 提及，只记录为时间线；如需处理，请 @ 提及机器人",
	user_denied: "发送者已被加入黑名单；请调整渠道黑名单后再试",
	user_not_allowed: "发送者不在允许名单中；请由管理员将其加入渠道允许名单",
	group_not_listened: "群聊未开启监听；请在渠道设置中监听该群",
	passive_disabled: "未 @ 提及且未开启群聊旁听；请 @ 提及机器人或开启旁听",
	group_unsupported: "该渠道不支持群聊",
	direct_disabled: "该会话的私聊触发已关闭；请在渠道设置中开启",
	direct_not_mentioned: "私聊未提及机器人",
	empty_message: "消息没有可处理的正文",
	self_message: "机器人自己的消息不触发",
	wrong_thread: "消息不属于当前机器人或会话",
	unmatched_answer: "未匹配到待回答的问题",
	already_answered: "问题已回答，不再重复处理",
	channel_disabled: "渠道未开启监听",
	duplicate_event: "重复事件，不重复处理",
	duplicate_message: "重复消息，不重复处理",
	observer_ignored: "群聊旁听判定为无需处理",
	observer_error: "群聊旁听评估失败，消息已暂存",
	hourly_budget_exceeded: "群聊旁听达到每小时预算，消息已暂存",
	rejected: "未通过来源准入"
};
function admissionReason(code) {
	return ADMISSION_REASONS[code] ?? "未通过来源准入";
}
function conciseReason(value, fallback, maxLength = 160) {
	return Array.from(value, (char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127 ? " " : char).join("").replace(/\s+/g, " ").replace(/([?&](?:access_token|token|secret|password|key)=)[^&\s]+/gi, "$1***").trim().slice(0, maxLength) || fallback;
}
// src/service/trigger-routing.ts
const CLOSED_STATUS = [
	"done",
	"completed",
	"cancelled"
];
function isLiveTicket(ticket) {
	return !CLOSED_STATUS.includes(ticket.status);
}
function ticketTarget(ticket) {
	return {
		key: `${ticket.projectId}:ticket:${ticket.id}`,
		type: "manager",
		projectId: ticket.projectId,
		ticketId: ticket.id
	};
}
function models(trx) {
	return {
		inbox: new Inbox(trx),
		thread: new Thread(trx),
		ticket: new Ticket(trx),
		trigger: new Trigger(trx),
		route: new TriggerRoute(trx),
		disposition: new TriggerDisposition(trx),
		links: new TicketThread(trx)
	};
}
function transact(work) {
	return db.transaction().execute((trx) => work(models(trx)));
}
function readModels() {
	return models(db);
}
async function ownersWithin(m, trigger) {
	if (!trigger.human) return [];
	return (await m.route.owners(trigger.id)).map((owner) => owner.ticketId);
}
async function deliverWithin(m, triggerId, entries, evaluationReason, at) {
	const pending = [];
	for (const entry of entries) {
		const inboxId = entry.inboxId ?? `${triggerId}:inbox:${entry.target.key}`;
		if (await m.inbox.findById(inboxId)) continue;
		pending.push({
			entry,
			inboxId
		});
	}
	if (!pending.length) return { created: 0 };
	await m.disposition.appendIfLatestDiffers({
		triggerId,
		stage: "evaluation",
		outcome: "entered",
		reason: evaluationReason,
		at
	});
	for (const { entry, inboxId } of pending) {
		await m.inbox.enqueue({
			id: inboxId,
			type: entry.target.type,
			origin: entry.origin,
			kind: entry.kind,
			message: entry.message,
			title: entry.title ?? null,
			projectId: entry.target.projectId,
			ticketId: entry.target.ticketId,
			triggerId,
			threadId: entry.threadId ?? null
		});
		await m.disposition.append({
			triggerId,
			stage: "delivery",
			outcome: "queued",
			reason: entry.reason,
			at,
			ticketId: entry.target.ticketId
		});
	}
	return { created: pending.length };
}
async function queueReassessmentWithin(m, trigger, at) {
	const state = await m.route.find(trigger.id);
	if (!state || state.requeued) return false;
	const thread = await m.thread.findById(trigger.threadId);
	const reasons = state.handbacks.map((item) => `${item.ticketId}：${item.reason}`).join("\n");
	await m.inbox.enqueue({
		id: `${trigger.id}:inbox:main:reassess`,
		type: "orchestrator",
		origin: "channel",
		kind: "trigger",
		message: `相关工单都已交回这条消息，请重新评估归属：\n${reasons}\n\n原消息：\n${trigger.text}`,
		title: thread?.title ?? null,
		projectId: thread?.projectId ?? null,
		ticketId: null,
		triggerId: trigger.id,
		threadId: trigger.threadId
	});
	await m.route.markRequeued(trigger.id, at);
	return true;
}
function evaluationLabel(targets) {
	const labels = targets.map((target) => {
		if (target.type === "orchestrator") return "主编排";
		if (target.ticketId) return `工单 ${target.ticketId}`;
		return "项目编排";
	});
	return `进入评估：${[...new Set(labels)].join("、")}`;
}
const triggerRouting = defineService({
	ticketTarget,
	isLiveTicket,
	async state(triggerId) {
		const trigger = await db.trigger.findById(triggerId);
		return trigger ? {
			trigger,
			state: await db.triggerRoute.find(trigger.id)
		} : void 0;
	},
	async recordAdmission(triggerId, outcome, reason, at = (/* @__PURE__ */ new Date()).toISOString()) {
		if (!await db.triggerDisposition.appendIfLatestDiffers({
			triggerId,
			stage: "admission",
			outcome,
			reason,
			at
		})) return false;
		if (outcome !== "admitted") await db.triggerDisposition.appendIfLatestDiffers({
			triggerId,
			stage: "evaluation",
			outcome: "skipped",
			reason: "未通过来源准入，未进入评估",
			at
		});
		return true;
	},
	async recordAdmitted(triggerId, reason, at = (/* @__PURE__ */ new Date()).toISOString()) {
		return triggerRouting.recordAdmission(triggerId, "admitted", reason, at);
	},
	async recordRejected(triggerId, code, at = (/* @__PURE__ */ new Date()).toISOString()) {
		return triggerRouting.recordAdmission(triggerId, code, admissionReason(code), at);
	},
	async recordEvaluationSkipped(triggerId, reason, at = (/* @__PURE__ */ new Date()).toISOString()) {
		await db.triggerDisposition.appendIfLatestDiffers({
			triggerId,
			stage: "evaluation",
			outcome: "skipped",
			reason,
			at
		});
	},
	async recordTicket(triggerId, ticketId, at = (/* @__PURE__ */ new Date()).toISOString(), note) {
		const detail = note ? conciseReason(note, "", 120) : "";
		await db.triggerDisposition.append({
			triggerId,
			stage: "ticket",
			outcome: "created",
			reason: detail ? `已创建工单 ${ticketId}：${detail}` : `已创建工单 ${ticketId}`,
			at,
			ticketId
		});
	},
	async recordApprovalDenied(triggerId, code, actorName, at = (/* @__PURE__ */ new Date()).toISOString()) {
		const actor = actorName?.trim();
		await db.triggerDisposition.append({
			triggerId,
			stage: "approval",
			outcome: code,
			reason: actor ? `${actor} 不是管理员，不能审批建单；请由管理员确认` : `${admissionReason(code)}；审批未通过`,
			at
		});
	},
	async recordFanout(triggerId, entries) {
		const trigger = await db.trigger.findById(triggerId);
		if (!trigger) return void 0;
		const normalized = entries.map((entry) => typeof entry === "string" ? {
			ticketId: entry,
			role: "follow"
		} : entry);
		return db.triggerRoute.ensureFanout(trigger.id, normalized, (/* @__PURE__ */ new Date()).toISOString());
	},
	async deliver(triggerId, entries, evaluationReason, at = (/* @__PURE__ */ new Date()).toISOString()) {
		const targets = entries.map((entry) => entry.target);
		return transact((m) => deliverWithin(m, triggerId, entries, evaluationReason ?? evaluationLabel(targets), at));
	},
	async isContextOnly(triggerId, ticketId) {
		return await db.triggerRoute.relationOf(triggerId, ticketId) === "context";
	},
	async deliverToTicket(triggerId, thread, ticket, title, message, relation) {
		const context = relation === "context";
		await triggerRouting.deliver(triggerId, [{
			target: ticketTarget(ticket),
			origin: "channel",
			kind: context ? "notice" : "trigger",
			title: context ? `仅上下文 · ${title}` : title,
			message,
			threadId: thread.id,
			reason: context ? `仅上下文投递：${ticket.id}` : `发给工单 ${ticket.id} 的项目编排`
		}], context ? `仅上下文投递：工单 ${ticket.id}` : evaluationLabel([ticketTarget(ticket)]));
	},
	async owners(triggerId) {
		const trigger = await db.trigger.findById(triggerId);
		return trigger ? ownersWithin(readModels(), trigger) : [];
	},
	async traces(triggerIds) {
		const ids = triggerIds ?? (await db.trigger.listRecent(1e3)).map((row) => row.id);
		if (!ids.length) return [];
		const [routes, dispositions] = await Promise.all([db.triggerRoute.listStates(ids), db.triggerDisposition.listByTriggers(ids)]);
		const dispositionsByTrigger = /* @__PURE__ */ new Map();
		for (const row of dispositions) {
			const entry = {
				id: row.id,
				triggerId: row.triggerId,
				stage: row.stage,
				outcome: row.outcome,
				reason: row.reason,
				at: row.at,
				ticketId: row.ticketId
			};
			const list = dispositionsByTrigger.get(row.triggerId);
			if (list) list.push(entry);
			else dispositionsByTrigger.set(row.triggerId, [entry]);
		}
		const traces = [];
		for (const triggerId of ids) {
			const route = routes.get(triggerId);
			const rows = dispositionsByTrigger.get(triggerId) ?? [];
			if (!route && !rows.length) continue;
			traces.push({
				triggerId,
				requeued: route?.requeued ?? false,
				requeuedAt: route?.requeuedAt ?? null,
				fanout: route?.fanouts ?? [],
				handbacks: route?.handbacks ?? [],
				dispositions: rows
			});
		}
		return traces;
	},
	async dispatchToSubscribedTickets(triggerId, thread, ticketsOrTitle, titleOrMessage, explicitMessage) {
		const title = typeof ticketsOrTitle === "string" ? ticketsOrTitle : titleOrMessage;
		const message = typeof ticketsOrTitle === "string" ? titleOrMessage : explicitMessage ?? title;
		const passedTickets = Array.isArray(ticketsOrTitle) ? ticketsOrTitle : void 0;
		return transact(async (m) => {
			const trigger = await m.trigger.findById(triggerId);
			if (!trigger || !trigger.human) return false;
			const state = await m.route.find(trigger.id);
			if (state?.requeued) return true;
			const links = await m.links.listByThread(thread.id);
			const relationByTicket = new Map(links.map((link) => [link.ticketId, link.relation]));
			const live = (passedTickets ?? (await Promise.all(links.map((link) => m.ticket.findById(link.ticketId)))).filter((ticket) => ticket !== void 0)).filter((ticket) => isLiveTicket(ticket));
			if (!live.length) return false;
			const full = live.filter((ticket) => relationByTicket.get(ticket.id) !== "context");
			const context = live.filter((ticket) => relationByTicket.get(ticket.id) === "context");
			let allowedFull;
			let allowedContext = [];
			if (state) {
				const returned = new Set(state.handbacks.map((item) => item.ticketId));
				allowedFull = full.filter((ticket) => state.fanout.includes(ticket.id) && !returned.has(ticket.id));
			} else {
				allowedFull = full;
				allowedContext = context;
				await m.route.ensureFanout(trigger.id, [...allowedFull.map((ticket) => ({
					ticketId: ticket.id,
					role: "follow",
					relation: relationByTicket.get(ticket.id) ?? "followed"
				})), ...allowedContext.map((ticket) => ({
					ticketId: ticket.id,
					role: "follow",
					relation: "context"
				}))], (/* @__PURE__ */ new Date()).toISOString());
			}
			const at = (/* @__PURE__ */ new Date()).toISOString();
			const entries = [...allowedFull.map((ticket) => ({
				target: ticketTarget(ticket),
				origin: "channel",
				kind: "trigger",
				title,
				message,
				threadId: thread.id,
				reason: `发给工单 ${ticket.id} 的项目编排`
			})), ...allowedContext.map((ticket) => ({
				target: ticketTarget(ticket),
				origin: "channel",
				kind: "notice",
				title: `仅上下文 · ${title}`,
				message,
				threadId: thread.id,
				reason: `仅上下文投递：${ticket.id}`
			}))];
			if (entries.length) await deliverWithin(m, trigger.id, entries, evaluationLabel(entries.map((entry) => entry.target)), at);
			if (state) return state.entries.some((item) => item.relation !== "context") || allowedFull.length > 0;
			return allowedFull.length > 0;
		});
	},
	async handback(ticketId, triggerId, reason, actor) {
		const trimmed = reason.trim();
		if (!trimmed) throw new Error("交回触发必须说明原因");
		const clean = conciseReason(trimmed, trimmed, 200);
		return transact(async (m) => {
			const [ticket, trigger] = await Promise.all([m.ticket.findById(ticketId), m.trigger.findById(triggerId)]);
			if (!ticket || !trigger) throw new Error("工单或触发不存在");
			if (!trigger.human) throw new Error("只有人的消息需要判断归属，机器人消息只作上下文");
			if (ticket.status === "cancelled") throw new Error("已取消的工单不再判断触发归属");
			const mails = (await m.inbox.listByTicket(ticketId)).filter((row) => row.triggerId === triggerId && row.kind === "trigger");
			if (await m.route.relationOf(trigger.id, ticketId) === "context") throw new Error("仅上下文订阅不能接手或交回触发");
			let state = await m.route.find(trigger.id);
			if (!state) {
				if (!mails.length) throw new Error("该触发未投递给此工单");
				state = await m.route.ensureFanout(trigger.id, [{
					ticketId,
					role: "follow"
				}], (/* @__PURE__ */ new Date()).toISOString());
			}
			if (!state.fanout.includes(ticketId) && !mails.length) throw new Error("该触发未投递给此工单");
			const now = (/* @__PURE__ */ new Date()).toISOString();
			if (await m.route.handbackOf(trigger.id, ticketId)) return {
				handedBack: false,
				alreadyHandedBack: true,
				queued: false,
				owners: await ownersWithin(m, trigger)
			};
			if (mails.some((mail) => mail.releasedAt)) return {
				handedBack: false,
				alreadyReleased: true,
				queued: false,
				owners: await ownersWithin(m, trigger)
			};
			if (!(await m.route.recordHandback(trigger.id, ticketId, clean, now)).added) return {
				handedBack: false,
				alreadyHandedBack: true,
				queued: false,
				owners: await ownersWithin(m, trigger)
			};
			await m.disposition.append({
				triggerId: trigger.id,
				stage: "handback",
				outcome: "handed_back",
				reason: clean,
				at: now,
				ticketId
			});
			for (const mail of mails) if (mail.status === "pending") await m.inbox.markDone(mail.id, now);
			if (actor?.role === "worker") await m.inbox.enqueue({
				id: `supermesh:handback:${trigger.id}:${ticketId}`,
				type: "manager",
				projectId: ticket.projectId,
				origin: "worker",
				kind: "notice",
				ticketId,
				threadId: trigger.threadId,
				triggerId: trigger.id,
				title: "触发已交回",
				message: `${ticketId} 已交回触发 ${trigger.id}：${clean}。这条通知只做收尾，不需要据此派工或回复。`
			});
			const owners = await ownersWithin(m, trigger);
			if (owners.length) {
				await m.disposition.append({
					triggerId: trigger.id,
					stage: "reassess",
					outcome: "waiting",
					reason: `仍有其他工单在处理：${owners.join("、")}，暂不重新评估`,
					at: now
				});
				return {
					handedBack: true,
					queued: false,
					owners
				};
			}
			const queued = await queueReassessmentWithin(m, trigger, now);
			if (queued) await m.disposition.append({
				triggerId: trigger.id,
				stage: "reassess",
				outcome: "queued",
				reason: "相关工单已全部交回，已交主编排重新评估",
				at: now
			});
			return {
				handedBack: true,
				queued,
				owners: []
			};
		});
	},
	async attach(ticketId, triggerId, note) {
		return transact(async (m) => {
			const [ticket, trigger] = await Promise.all([m.ticket.findById(ticketId), m.trigger.findById(triggerId)]);
			if (!ticket || !trigger) throw new Error("工单或触发不存在");
			if (ticket.status === "cancelled") throw new Error("已取消的工单不能再接收触发");
			const now = (/* @__PURE__ */ new Date()).toISOString();
			const currentRelation = await m.links.findRelation(ticket.id, trigger.threadId);
			if (currentRelation === "context") await m.links.setRelation(ticket.id, trigger.threadId, "followed");
			else if (!currentRelation) await m.links.link(ticket.id, trigger.threadId, now, "followed");
			const state = await m.route.reattach(trigger.id, ticket.id, "attach", now);
			const thread = await m.thread.findById(trigger.threadId);
			const trimmed = note?.trim() ?? "";
			const message = trimmed ? `${trimmed}\n\n${trigger.text}` : trigger.text;
			const reopened = await m.inbox.reopenTrigger(trigger.id, ticket.id, message, thread?.title ?? null, ticket.projectId, `${trigger.id}:inbox:${ticketTarget(ticket).key}`);
			if (!reopened) {
				const target = ticketTarget(ticket);
				await m.inbox.enqueue({
					id: `${trigger.id}:inbox:${target.key}`,
					type: "manager",
					origin: "channel",
					kind: "trigger",
					message,
					title: thread?.title ?? null,
					projectId: ticket.projectId,
					ticketId: ticket.id,
					triggerId: trigger.id,
					threadId: trigger.threadId
				});
			}
			const detail = trimmed ? conciseReason(trimmed, "", 120) : "";
			await m.disposition.append({
				triggerId: trigger.id,
				stage: "attach",
				outcome: "reattached",
				reason: detail ? `重新挂到该工单：${detail}` : "重新挂到该工单并恢复待处理",
				at: now,
				ticketId: ticket.id
			});
			return {
				ticketId: ticket.id,
				triggerId: trigger.id,
				fanout: state.fanout,
				reopened: Boolean(reopened)
			};
		});
	},
	async claim(ticketId, triggerId) {
		return db.triggerRoute.claim(ticketId, triggerId, (/* @__PURE__ */ new Date()).toISOString());
	},
	async claimPendingForTicket(ticketId) {
		return db.triggerRoute.claimPendingForTicket(ticketId, (/* @__PURE__ */ new Date()).toISOString());
	},
	async claimForReply(projectId, triggerId) {
		return db.triggerRoute.claimForProject(projectId, triggerId, (/* @__PURE__ */ new Date()).toISOString());
	},
	async reconcileClosed(at = (/* @__PURE__ */ new Date()).toISOString()) {
		const rows = await db.selectFrom("inbox").innerJoin("ticket", "ticket.id", "inbox.ticketId").select(["inbox.ticketId", "ticket.status"]).distinct().where("inbox.kind", "=", "trigger").where("inbox.triggerId", "is not", null).where("inbox.status", "=", "pending").where("inbox.releasedAt", "is", null).where("ticket.status", "in", [...CLOSED_STATUS]).execute();
		for (const row of rows) {
			if (!row.ticketId) continue;
			await db.transaction().execute((trx) => new TriggerRoute(trx).releaseTicket(row.ticketId, row.status, at));
		}
		return rows.length;
	},
	async followup(row, role) {
		if (!row.triggerId) return void 0;
		const relation = row.ticketId ? await db.triggerRoute.relationOf(row.triggerId, row.ticketId) : void 0;
		if (row.kind !== "trigger" && !(row.kind === "notice" && relation === "context")) return void 0;
		const [handback, ownerRows, route] = await Promise.all([
			row.ticketId ? db.triggerRoute.handbackOf(row.triggerId, row.ticketId) : Promise.resolve(void 0),
			db.triggerRoute.owners(row.triggerId),
			db.triggerRoute.route(row.triggerId)
		]);
		const owners = ownerRows.map((owner) => ({
			ticketId: owner.ticketId,
			role: "manager",
			read: owner.read,
			claimed: owner.claimed
		}));
		const read = row.readAt !== null;
		const claimed = row.claimedAt !== null;
		let state;
		if (relation === "context" && row.kind !== "trigger") state = row.releasedAt ? "released" : row.status === "done" ? "resolved" : "context";
		else if (handback) state = "handed-back";
		else if (row.releasedAt) state = row.type === "orchestrator" && row.releasedTo === "orchestrator" && row.status === "pending" ? "returned" : "released";
		else if (row.claimedAt) state = "claimed";
		else if (row.readAt) state = "read";
		else if (row.status === "pending") state = "delivered";
		else state = "resolved";
		let owner = null;
		if (owners.length === 1) owner = {
			role: "manager",
			ticketId: owners[0].ticketId
		};
		else if (owners.length === 0 && (row.type === "orchestrator" || row.releasedTo === "orchestrator" || Boolean(route?.requeuedAt))) owner = {
			role: "orchestrator",
			ticketId: null
		};
		let needsAction = false;
		const active = row.status === "pending";
		if (active && !row.releasedAt && !handback) {
			if (role === "manager") needsAction = row.type === "manager" && Boolean(row.ticketId) && relation !== "context";
			else if (role === "orchestrator" && row.type === "orchestrator") needsAction = owners.length === 0;
		} else if (active && row.type === "orchestrator" && row.releasedAt && row.releasedTo === "orchestrator" && role === "orchestrator") needsAction = owners.length === 0;
		return {
			relation: relation ?? null,
			state,
			read,
			claimed,
			owners,
			owner,
			ownerRole: owner?.role ?? null,
			ownerTicketId: owner?.ticketId ?? null,
			needsAction
		};
	},
	async ticketFollowups(ticketId) {
		const rows = await db.inbox.listByTicket(ticketId);
		const result = [];
		for (const row of rows) {
			if (!row.triggerId) continue;
			const relation = await db.triggerRoute.relationOf(row.triggerId, ticketId);
			if (row.kind !== "trigger" && !(row.kind === "notice" && relation === "context")) continue;
			const followup = await triggerRouting.followup(row, "manager");
			if (followup) result.push({
				...row,
				followup
			});
		}
		return result.sort((left, right) => right.createdAt.localeCompare(left.createdAt) || right.seq - left.seq);
	},
	async ticketFollowupsCompact(ticketId) {
		return (await triggerRouting.ticketFollowups(ticketId)).filter((row) => row.followup.state !== "resolved").map((row) => ({
			triggerId: row.triggerId,
			threadId: row.threadId,
			relation: row.followup.relation,
			state: row.followup.state,
			read: row.followup.read,
			claimed: row.followup.claimed,
			ownerRole: row.followup.ownerRole,
			ownerTicketId: row.followup.ownerTicketId,
			owners: row.followup.owners,
			needsAction: row.followup.needsAction
		}));
	}
});
// src/service/courier.ts
/** 没有活票的话题，最后一次活动超过这个时长就不再轮询（官方 POLL_HORIZON_MS）。 */
const POLL_HORIZON_MS = 12096e5;
const orchestratorDeliveryKey = "main";
/** 做完的票：人再 @ 可以唤醒它，但它已经不占着这条话题。 */
const FINISHED_TICKET_STATUS = ["done", "completed"];
/** 同话题投递串行化：同一时刻只允许一条在途，避免重复发言。 */
const publishing = /* @__PURE__ */ new Map();
const courier = defineService({
	async state(channel, scope, name) {
		const row = await db.sourceState.find(channel, `${scope}:${name}`);
		return row ? JSON.parse(row.value) : void 0;
	},
	async record(channel, scope, name, value) {
		await db.sourceState.set(channel, `${scope}:${name}`, JSON.stringify(value), now());
	},
	async pages(fetchPage) {
		const rows = [];
		let etag = null;
		for (let page = 1;; page++) {
			const value = await fetchPage(page);
			if (page === 1) {
				if (value.notModified) return {
					rows: [],
					notModified: true,
					etag: value.etag ?? null
				};
				etag = value.etag ?? null;
			}
			rows.push(...value.rows);
			if (value.rows.length < 100) return {
				rows,
				notModified: false,
				etag
			};
		}
	},
	page(items, offset, limit) {
		if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) throw new ChannelError("invalid_pagination");
		return {
			items: items.slice(offset, offset + limit),
			next_offset: offset + limit < items.length ? offset + limit : null
		};
	},
	async stream(input) {
		const cursor = await courier.state(input.channel, input.scope, `cursor:${input.name}`) ?? input.initial;
		const startedAt = now();
		const value = await input.read(cursor);
		if (value.notModified) return;
		const revisions = [];
		let firstError;
		for (const row of value.rows) {
			input.signal?.throwIfAborted();
			try {
				await input.accept(row);
			} catch (error) {
				if (input.signal?.aborted) throw error;
				firstError ??= error;
			}
			revisions.push(digest(row));
		}
		if (firstError) throw firstError;
		const signature = digest(revisions.sort());
		const next = {
			...input.advance(cursor, value.rows, startedAt),
			signature,
			through: startedAt
		};
		if (value.etag !== void 0) next.etag = value.etag;
		await courier.record(input.channel, input.scope, `cursor:${input.name}`, next);
	},
	/**
	* 触发邮件的收件人：有票跟着就投给票所在项目；没有票时按话题分诊结论投给主编排或项目。
	* 无论投给谁，都把话题已匹配的项目一起带上 —— 主编排据此知道该翻哪个项目的上下文，不必拿仓库名猜。
	*/
	route(thread, ticket) {
		if (ticket) return ticketTarget(ticket);
		const claimed = thread.triage === "claimed" ? thread.projectId : null;
		return {
			key: claimed ?? orchestratorDeliveryKey,
			type: claimed ? "manager" : "orchestrator",
			projectId: thread.projectId,
			ticketId: null
		};
	},
	/**
	* 一条触发在订阅里该投给谁。
	*
	* 人叫停的票保留订阅，但那条线已经停了：既不投递，也不借订阅把票拉回来。
	* 所以只剩已取消的票跟着时，人的话回主编排重新分诊 —— 那里的新活要重新接受；
	* 机器人和 CI 在同样的情况下只是上下文，不叫醒任何人。
	*
	* 一条话题可以先后跟过多张票（做完的那张不挡新活）。当前工作线是最后一张：
	* 只要还有活票跟着，人新的 @ 就归它，更早的终态票不能被一起拉起来变成两条并行的工作线。
	*/
	recipients(input) {
		const revive = [];
		const follow = [];
		const followers = input.tickets.filter((ticket) => ticket.status !== "cancelled");
		const current = followers.at(-1);
		const working = followers.some((ticket) => !FINISHED_TICKET_STATUS.includes(ticket.status));
		for (const ticket of followers) {
			const target = courier.route(input.thread, ticket);
			if (FINISHED_TICKET_STATUS.includes(ticket.status)) {
				if (!working && input.fresh && input.mentioned && ticket.id === current?.id) revive.push({
					ticket,
					target
				});
				continue;
			}
			follow.push({
				ticket,
				target
			});
		}
		if (followers.length) return {
			revive,
			follow,
			fallback: null
		};
		const ignored = input.thread.triage === "ignored" && !input.mentioned;
		return {
			revive,
			follow,
			fallback: input.fresh && input.human && !ignored ? {
				key: orchestratorDeliveryKey,
				type: "orchestrator",
				projectId: input.thread.projectId,
				ticketId: null
			} : null
		};
	},
	async ingest(port, thread, row, kind, baseline, sourceKind) {
		const bots = await port.bots();
		const actorName = port.actor(row);
		const self = actorName !== "" && bots.some((bot) => bot.name.toLowerCase() === actorName.toLowerCase());
		const human = port.human(row, bots);
		const body = port.body(row);
		const mentioned = port.mentioned(body, bots);
		const at = port.at(row, kind);
		const id = `${thread.id}:${sourceKind}:${identity(row.id)}`;
		const previous = await db.trigger.findById(id);
		const fresh = !previous || previous.mentioned === 0 && mentioned;
		await db.trigger.ingest({
			id,
			channelId: port.channel,
			threadId: thread.id,
			kind,
			actorName,
			human: Number(human),
			mentioned: Number(mentioned),
			text: body,
			url: port.url(row, sourceKind, thread),
			at,
			ref: port.ref(row)
		});
		const links = await db.ticketThread.listByThread(thread.id);
		const subscriptions = links.filter((link) => link.relation !== "context").map((link) => link.ticketId);
		const relationByTicket = new Map(links.map((link) => [link.ticketId, link.relation]));
		const historical = port.createdAt(row) < baseline;
		const { inferred } = await setting.load();
		const admin = await administrator.isAdministrator(port.channel, actorName);
		const admission = {
			self,
			human,
			historical,
			subscribed: subscriptions.length > 0,
			admin,
			mentioned,
			kind,
			issue: thread.kind === "issue",
			ignored: thread.triage === "ignored",
			inferred
		};
		const strength = channelTriggerStrength(admission);
		if (!strength) {
			const rejection = channelTriggerRejection(admission) ?? "rejected";
			await triggerRouting.recordRejected(id, rejection, now());
			if (mentioned && rejection === "not_administrator") console.warn(`[${port.channel}:ingest] ${thread.url ?? thread.id} ${actorName} -> not_administrator`);
			return;
		}
		const passedReason = admission.self ? "自己新建的 Issue，回到主编排处理" : admission.subscribed ? admission.human && admission.admin ? admission.mentioned ? "已订阅话题上的管理员 @ 提及跟进" : "已订阅话题上的管理员跟进" : admission.mentioned ? "已订阅话题上的 @ 提及跟进" : "已订阅话题上的消息跟进" : mentioned && admin ? "管理员 @ 提及，进入评估" : "管理员新建话题，按自动分诊规则进入评估";
		await triggerRouting.recordAdmitted(id, passedReason, now());
		const deliveries = /* @__PURE__ */ new Map();
		const offer = (target, reason, extra) => {
			if (!deliveries.has(target.key)) deliveries.set(target.key, {
				target,
				origin: "channel",
				kind: extra?.kind ?? "trigger",
				message: body,
				title: extra?.title ?? thread.title,
				threadId: thread.id,
				reason
			});
		};
		const pendingClaims = [];
		const contextTickets = [];
		for (const link of links) {
			if (link.relation !== "context") continue;
			const ticket = await db.ticket.findById(link.ticketId);
			if (ticket && triggerRouting.isLiveTicket(ticket)) contextTickets.push(ticket);
		}
		const offerContext = () => {
			for (const ticket of contextTickets) offer(ticketTarget(ticket), `仅上下文投递：${ticket.id}`, {
				kind: "notice",
				title: `仅上下文 · ${thread.title}`
			});
		};
		let requeued = false;
		if (subscriptions.length) {
			const tickets = (await Promise.all(subscriptions.map((ticketId) => db.ticket.findById(ticketId)))).filter((ticket) => ticket !== void 0);
			const plan = courier.recipients({
				thread,
				tickets,
				human,
				mentioned,
				fresh
			});
			const state = (await triggerRouting.state(id))?.state;
			requeued = Boolean(state?.requeued);
			if (!state) {
				const fanout = [
					...plan.revive.map((item) => ({
						ticketId: item.ticket.id,
						role: "revive",
						relation: relationByTicket.get(item.ticket.id) ?? "followed"
					})),
					...plan.follow.map((item) => ({
						ticketId: item.ticket.id,
						role: "follow",
						relation: relationByTicket.get(item.ticket.id) ?? "followed"
					})),
					...contextTickets.map((ticket) => ({
						ticketId: ticket.id,
						role: "follow",
						relation: "context"
					}))
				];
				if (fanout.length) await triggerRouting.recordFanout(id, fanout);
			}
			const returned = new Set(state?.handbacks?.map((item) => item.ticketId));
			const allowed = (ticketId) => {
				if (state?.requeued) return false;
				return !state || state.fanout.includes(ticketId) && !returned.has(ticketId);
			};
			for (const { ticket, target } of plan.revive.filter((item) => allowed(item.ticket.id))) {
				const decision = await authorization.recheck(ticket.id);
				if (!decision.allowed) {
					await authorization.notifyDenied(ticket.id, decision);
					continue;
				}
				if (!await db.ticket.revive(ticket.id, at)) continue;
				await db.worker.queue(ticket.id, ticket.projectId, void 0, false, "human");
				offer(target, `发给工单 ${ticket.id} 的项目编排，并重新唤醒该工单`);
				pendingClaims.push(ticket.id);
			}
			for (const { ticket, target } of plan.follow.filter((item) => allowed(item.ticket.id))) {
				if (fresh && human && kind === "comment") {
					await port.onSubscribedTicket?.(ticket);
					if (ticket.status === "review" && !ticket.paused) pendingClaims.push(ticket.id);
				}
				offer(target, `发给工单 ${ticket.id} 的项目编排`);
			}
			if (plan.fallback) offer(plan.fallback, "发给主编排评估归属");
			if (!state) offerContext();
		} else {
			const state = (await triggerRouting.state(id))?.state;
			requeued = Boolean(state?.requeued);
			if (!state && contextTickets.length) {
				await triggerRouting.recordFanout(id, contextTickets.map((ticket) => ({
					ticketId: ticket.id,
					role: "follow",
					relation: "context"
				})));
				offerContext();
			}
			const target = strength === "self" ? {
				key: orchestratorDeliveryKey,
				type: "orchestrator",
				projectId: thread.projectId,
				ticketId: null
			} : courier.route(thread, null);
			offer(target, strength === "self" ? "发给主编排（自己创建的 Issue）" : target.type === "orchestrator" ? "发给主编排评估归属" : "发给项目编排处理");
		}
		if (deliveries.size) {
			await triggerRouting.deliver(id, [...deliveries.values()], void 0, now());
			for (const ticketId of pendingClaims) await triggerRouting.claim(ticketId, id);
		} else if (fresh) await triggerRouting.recordEvaluationSkipped(id, requeued ? "该触发已交回重新评估，不再投递给原工单" : "没有可投递的目标，未进入评估", now());
	},
	async answers(port, thread, row, environment, sourceKind) {
		if (thread.channelId !== port.channel || typeof row.body !== "string") return;
		const replies = repositoryReplies(row.body, environment.login);
		if (!replies.length || !await port.admin(row)) return;
		if ((await db.trigger.findById(`${thread.id}:${sourceKind}:${identity(row.id)}`))?.text === row.body) return;
		const at = timestamp(row.created_at ?? row.submitted_at);
		const scope = await port.scope(thread);
		const pending = [];
		for (const ask of await db.inbox.listPendingAsk()) {
			if (ask.createdAt > at || ask.threadId && ask.threadId !== thread.id) continue;
			const trigger = ask.triggerId && await db.trigger.findById(ask.triggerId);
			if (!trigger || trigger.threadId !== thread.id) continue;
			if ((await courier.state(port.channel, scope, `comment:${ask.id}`))?.providerId !== environment.providerId) continue;
			if (ask.ticketId) {
				const ticket = await db.ticket.findById(ask.ticketId);
				if (!ticket || [
					"done",
					"completed",
					"cancelled"
				].includes(ticket.status)) continue;
			}
			pending.push(ask);
		}
		for (const [id, answer] of repositoryAnswers(replies, pending)) await db.inbox.answerByUser(id, answer, now());
	},
	async publish(port, inboxId, signal) {
		const destination = async (row) => {
			if (row.type !== "user" || !["notice", "ask"].includes(row.kind) || !row.triggerId) throw new ChannelError("invalid_delivery");
			const trigger = await db.trigger.findById(row.triggerId);
			const thread = trigger && await db.thread.findById(trigger.threadId);
			if (!thread?.url || thread.channelId !== port.channel || !["issue", "pull"].includes(thread.kind) || row.threadId && row.threadId !== thread.id) throw new ChannelError("no_reply_address");
			const target = await port.parse(thread.url);
			const project = await projectFor(port, thread, target);
			if (row.ticketId) {
				const ticket = await db.ticket.findById(row.ticketId);
				if (row.kind === "ask" && ticket && [
					"done",
					"completed",
					"cancelled"
				].includes(ticket.status)) throw new ChannelError("delivery_superseded");
				if (!ticket || ticket.projectId !== project.id) throw new ChannelError("scope_denied");
				if (ticket.paused) throw new ChannelError("human_paused");
				if (!(await db.ticketThread.listTicketIds(thread.id)).includes(ticket.id)) throw new ChannelError("unsubscribed_thread");
			}
			return {
				thread,
				target,
				project
			};
		};
		const deliver = async () => {
			let row = await db.inbox.findById(inboxId);
			if (!row) return {
				ok: false,
				reason: "unknown_delivery"
			};
			if (row.status === "done") return { ok: true };
			if (row.status === "cancelled") return {
				ok: false,
				reason: "delivery_superseded"
			};
			let posting = false;
			try {
				const { thread, target, project } = await destination(row);
				const environment = await port.probe(project.id, signal);
				const scope = port.scope(target);
				const legacyMarker = `<!-- supermesh:${row.id} -->`;
				let marker = row.kind === "ask" ? `<!-- supermesh:${digest(row.id)} -->` : legacyMarker;
				const receipt = await courier.state(port.channel, scope, `comment:${row.id}`);
				if (receipt) {
					if (receipt.providerId !== environment.providerId || receipt.marker !== marker && receipt.marker !== legacyMarker) throw new ChannelError("managed_comment_mismatch");
					await db.inbox.resetDelivery(row.id, now());
					if (row.kind === "notice") await db.inbox.markDone(row.id, now());
					return {
						ok: true,
						remoteId: receipt.remoteId
					};
				}
				if (row.nextRetryAt && row.nextRetryAt > now()) return {
					ok: false,
					reason: "retry_pending"
				};
				for (const previous of await db.inbox.listOutgoing()) {
					if (previous.id === row.id || previous.seq >= row.seq || previous.ticketId !== row.ticketId || previous.status !== "pending" || previous.deliveryState !== "sending" && previous.deliveryError !== "publishing") continue;
					if ((previous.threadId ?? (previous.triggerId ? (await db.trigger.findById(previous.triggerId))?.threadId : void 0)) === thread.id && !await courier.state(port.channel, scope, `comment:${previous.id}`)) {
						await courier.blocked(row, "earlier_delivery_pending");
						return {
							ok: false,
							reason: "earlier_delivery_pending"
						};
					}
				}
				const existing = (await port.comments(target, signal)).filter((comment) => port.authorId(comment) === environment.providerId && (port.body(comment).includes(marker) || port.body(comment).includes(legacyMarker)));
				if (existing.length > 1) throw new ChannelError("ambiguous_delivery");
				let remote = existing[0];
				if (remote && port.body(remote).includes(legacyMarker)) marker = legacyMarker;
				if (!remote) {
					if (row.deliveryState === "failed" && row.nextRetryAt === null || row.deliveryState === "sending" || row.deliveryError === "publishing") {
						await db.inbox.markStalled(row.id, "transport_unknown");
						return {
							ok: false,
							reason: "transport_unknown"
						};
					}
					const current = await db.inbox.findById(row.id);
					if (!current || current.status !== "pending" || current.type !== row.type || current.kind !== row.kind) return {
						ok: false,
						reason: "delivery_superseded"
					};
					await destination(current);
					await db.inbox.markSending(row.id);
					posting = true;
					const body = row.kind === "ask" ? repositoryQuestion(row.message, environment.login) : row.message;
					remote = await port.post(target, `${body}\n\n${marker}`, signal);
				}
				if (port.authorId(remote) !== environment.providerId || !port.body(remote).includes(marker)) throw new ChannelError("managed_comment_mismatch");
				const result = {
					remoteId: identity(remote.id),
					providerId: environment.providerId,
					marker,
					url: port.commentUrl(remote, target)
				};
				await courier.record(port.channel, scope, `comment:${row.id}`, result);
				await db.inbox.resetDelivery(row.id, now());
				if (row.kind === "notice") await db.inbox.markDone(row.id, now());
				return {
					ok: true,
					remoteId: result.remoteId
				};
			} catch (error) {
				const code = courier.failureCode(error);
				const reason = courier.failure(error, port.detail);
				if (posting && ![
					"rate_limited",
					"forbidden",
					"not_found",
					"not_logged_in",
					"remote_rejected"
				].includes(code)) await courier.stall(row, reason);
				else if (![
					"human_paused",
					"project_disabled",
					"channel_disabled",
					"retry_pending",
					...port.skipReasons
				].includes(code)) {
					row = await db.inbox.findById(row.id);
					const settings = await setting.load();
					const attempts = row.deliveryAttempts + (posting ? 0 : 1);
					if (attempts >= settings.deliveryMaxAttempts) await courier.stall(row, reason);
					else {
						const seconds = courier.retryDelay(error, attempts, settings.deliveryRetryCeilingSeconds);
						const nextRetryAt = new Date(Date.now() + seconds * 1e3).toISOString();
						if (posting) await db.inbox.recordAttemptFailure(row.id, reason, nextRetryAt);
						else await db.inbox.recordDeliveryFailure(row.id, reason, nextRetryAt);
					}
				}
				if (signal?.aborted) throw error;
				return {
					ok: false,
					reason: posting && code === "interrupted" ? "transport_unknown" : reason
				};
			}
		};
		return singlet.immediate(`${port.channel}:exclusive:publish:${inboxId}`, async () => {
			const row = await db.inbox.findById(inboxId);
			const trigger = row?.triggerId ? await db.trigger.findById(row.triggerId) : void 0;
			const key = `${port.channel}:${trigger ? trigger.threadId : inboxId}`;
			const task = (publishing.get(key) ?? Promise.resolve()).then(deliver);
			const barrier = task.then(() => void 0, () => void 0);
			publishing.set(key, barrier);
			try {
				return await task;
			} finally {
				if (publishing.get(key) === barrier) publishing.delete(key);
			}
		});
	},
	/**
	* 被同话题更早的在途回复挡住：记一次失败，到上限就 stall 并通知编排。
	*
	* 排队保护自己不能静默：排在前面那条一旦永远送不出去，后面的回复必须让编排知道没到，
	* 否则工具早就回过 queued，人却一直等一条永远不来的消息。
	*/
	async blocked(row, reason) {
		if (row.status !== "pending") return;
		const settings = await setting.load();
		const attempts = row.deliveryAttempts + 1;
		if (attempts >= settings.deliveryMaxAttempts) {
			await courier.stall(row, reason);
			return;
		}
		const seconds = Math.min(2 ** attempts, settings.deliveryRetryCeilingSeconds);
		await db.inbox.recordDeliveryFailure(row.id, reason, new Date(Date.now() + seconds * 1e3).toISOString());
	},
	/**
	* reply_channel 只回 queued；投递耗尽后必须通知编排，否则人不会知道回复没送到。
	*/
	async stall(row, reason) {
		await db.inbox.markStalled(row.id, reason);
		if (row.type !== "user") return;
		const target = await deliveryTargetSuffix(row);
		await db.inbox.enqueue({
			id: `supermesh:reply-failed:${row.id}`,
			type: row.projectId ? "manager" : "orchestrator",
			projectId: row.projectId,
			supervisorId: row.supervisorId,
			origin: "system",
			kind: "notice",
			ticketId: row.ticketId,
			threadId: row.threadId,
			triggerId: row.triggerId,
			title: "回复没有送达",
			message: `这条回复没能发到渠道（${reason}）：${row.message}${target}`
		}).catch(() => void 0);
	},
	async flush(port, signal) {
		signal?.throwIfAborted();
		if (!(await db.channel.findById(port.channel))?.enabled) return [];
		const results = [];
		for (const row of await db.inbox.listOutgoing()) {
			signal?.throwIfAborted();
			if (row.status !== "pending" || row.deliveryState === "failed" && row.nextRetryAt === null) continue;
			const trigger = row.triggerId && await db.trigger.findById(row.triggerId);
			if (trigger && trigger.channelId === port.channel) results.push({
				id: row.id,
				...await courier.publish(port, row.id, signal)
			});
		}
		return results;
	},
	async harvest(port, signal) {
		signal?.throwIfAborted();
		if (!(await db.channel.findById(port.channel))?.enabled) return [];
		const results = [];
		for (const project of await db.project.listAll()) {
			signal?.throwIfAborted();
			if (!project.enabled || !await port.scope(project)) continue;
			const outcome = await courier.collect(port, project.id, void 0, signal);
			if (!outcome.ok) port.onFailure?.(project, outcome.reason ?? "channel_operation_failed");
			results.push(outcome);
		}
		return results;
	},
	async collect(port, projectId, branch, signal) {
		if (branch) {
			await port.collectBranch(projectId, branch, signal);
			return {
				projectId,
				ok: true
			};
		}
		return singlet.immediate(`${port.channel}:exclusive:collect:${projectId}`, async () => {
			const errors = [];
			let scope;
			let project;
			const context = {
				channel: port.channel,
				projectId,
				scope: "",
				baseline: "",
				environment: {
					providerId: "",
					login: "",
					repositoryId: ""
				},
				attempt: async (step, operation) => {
					try {
						await operation();
					} catch (error) {
						if (signal?.aborted) throw error;
						errors.push(courier.reason(error, port.detail, step));
					}
				},
				fail: (error, step) => {
					if (signal?.aborted) throw error;
					errors.push(courier.reason(error, port.detail, step));
				}
			};
			let ready = false;
			try {
				project = await port.project(projectId);
				const environment = await port.probe(projectId, signal);
				const resolved = await port.scope(await port.project(projectId));
				if (!resolved) throw new ChannelError("unknown_repository");
				scope = resolved;
				const baseline = await courier.state(port.channel, scope, "baseline") ?? now();
				await courier.record(port.channel, scope, "baseline", baseline);
				context.scope = scope;
				context.baseline = baseline;
				context.environment = environment;
				ready = true;
			} catch (error) {
				if (signal?.aborted) throw error;
				errors.push(courier.reason(error, port.detail, "probe"));
			}
			if (ready) try {
				await port.collect(context, signal);
			} catch (error) {
				if (signal?.aborted) throw error;
				errors.push(courier.reason(error, port.detail, "collect"));
			}
			if (port.status && project) await courier.record(port.channel, projectId, "collection_status", {
				ok: !errors.length,
				reasons: [...new Set(errors)],
				collectedAt: now()
			});
			return errors.length ? {
				projectId,
				ok: false,
				reason: [...new Set(errors)].join(",")
			} : {
				projectId,
				ok: true
			};
		});
	},
	async polled(ticketIds, updatedAt, at = Date.now()) {
		if (!ticketIds.length) return true;
		const tickets = await Promise.all(ticketIds.map((id) => db.ticket.findById(id)));
		if (tickets.some((ticket) => !!ticket && ![
			"done",
			"completed",
			"cancelled"
		].includes(ticket.status))) return true;
		const times = [updatedAt ?? "", ...tickets.map((ticket) => ticket?.endedAt ?? "")].map((value) => Date.parse(value)).filter(Number.isFinite);
		return times.length > 0 && at - Math.max(...times) < POLL_HORIZON_MS;
	},
	/** 失败分类码：重试、跳过和终态判断只看它；给人看的原因由 failure() 拼出平台明细。 */
	failureCode(error) {
		if (error instanceof ChannelError) return error.code;
		if (error instanceof Error) return error.name === "AbortError" ? "interrupted" : "transport_unknown";
		return "transport_unknown";
	},
	failure(error, detail) {
		if (error instanceof ChannelError) return formatChannelFailure(error);
		if (error instanceof Error) {
			if (error.name === "AbortError") return "interrupted";
			const message = detail ? formatDeliveryError(sanitizePlatformText(error.message)) : void 0;
			return message ? `transport_unknown(${message})` : "transport_unknown";
		}
		return "transport_unknown";
	},
	/** 采集失败要能定位到步骤或接口：错误自带位置优先，其次用调用方给的步骤名。 */
	reason(error, detail, step) {
		const code = courier.failure(error, detail);
		const located = (error instanceof ChannelError ? error.location : void 0) ?? step;
		return located ? `${code}:${located}` : code;
	},
	retryDelay(error, attempts, ceiling) {
		return Math.max(error instanceof ChannelError ? error.retryAfterSeconds ?? 0 : 0, Math.min(ceiling, 2 ** Math.max(1, attempts)));
	}
});
/** 一条对外回复的失败原因：分类码在前，平台码和脱敏后的原话在后，能直接看出是窗口过期、权限还是网络。 */
function formatChannelFailure(error) {
	const head = error.hint ? `${error.code}(${error.hint})` : error.code;
	const codes = error.platform?.code ? `[${error.platform.code}]` : "";
	return formatDeliveryError(error.platform?.text ? `${head}${codes} ${error.platform.text}` : `${head}${codes}`) ?? `${head}${codes}`;
}
/** 失败回报里点名目标会话：人不用再翻宿主日志才知道是哪个群。 */
async function deliveryTargetSuffix(row) {
	const thread = row.threadId ? await db.thread.findById(row.threadId) : row.triggerId ? await db.trigger.findById(row.triggerId).then((trigger) => trigger ? db.thread.findById(trigger.threadId) : void 0) : void 0;
	return thread ? `\n目标会话：${formatDeliveryTarget(thread)}` : "";
}
/** 话题仓库对不上任何项目时把两边地址写进失败原因，否则回复只会停在 unknown_repository，看不出差在哪。 */
async function projectFor(port, thread, target) {
	let project;
	try {
		project = await port.projectFor(target);
	} catch (error) {
		if (!(error instanceof ChannelError) || error.code !== "unknown_repository") throw error;
	}
	if (project) return project;
	const bound = thread.projectId ? await db.project.findById(thread.projectId) : void 0;
	const scope = port.scope(target);
	throw new ChannelError("unknown_repository", void 0, void 0, bound?.remoteUrl ? `话题仓库 ${scope} 与项目远端地址 ${bound.remoteUrl} 不一致` : `话题仓库 ${scope} 未登记为项目`);
}
// src/service/admission.ts
const CLOSED_TICKET_STATUS = /* @__PURE__ */ new Set([
	"done",
	"completed",
	"cancelled"
]);
/** 管理员身份按来源渠道隔离：同名登录名不会跨渠道生效。 */
async function isChannelAdministrator(channelId, name) {
	return administrator.isAdministrator(channelId, name);
}
/** 触发作者是不是我们在该渠道的 bot 账号；读取时现查账号表，不额外存 self 列。 */
async function ownAccount(trigger) {
	const name = (trigger.actorName ?? "").toLowerCase();
	return name !== "" && (await db.channelAccount.findByChannel(trigger.channelId)).some((account) => account.role === "bot" && account.name.toLowerCase() === name);
}
async function chatAdministratorsFor(channelId, senderId) {
	if (channelId === "ds-bot" && senderId) {
		if (isMeshBotSender$1(channelId, senderId)) return [];
		const { appId } = await channel.meshBot();
		if (appId && senderId === `ds-bot:${appId}:user`) return [senderId];
	}
	return administrator.identities(channelId);
}
async function resolveChatTriggerAuthority(trigger, thread) {
	if (!isChatChannelId(trigger.channelId)) return null;
	const resolvedThread = thread ?? await db.thread.findById(trigger.threadId);
	const [meta, config] = await Promise.all([courier.state(trigger.channelId, "trigger_meta", trigger.id), chat.loadConfig(trigger.channelId).catch(() => trigger.channelId === "ds-bot" ? null : normalizeChatConfig(null))]);
	const extracted = resolvedThread ? extractChatScopeAndId(trigger.channelId, resolvedThread.refId) : extractChatScopeAndId(trigger.channelId, trigger.threadId);
	const scope = meta?.scope ?? extracted.scope;
	const chatId = meta?.chatId ?? extracted.chatId;
	const senderId = meta?.senderId || trigger.actorName || "";
	if (isPrivateChatChannel(trigger.channelId)) return {
		role: "admin",
		canDispatch: true,
		scope: "direct",
		chatId,
		senderId
	};
	if (!config || trigger.channelId === "ds-bot" && !trigger.human) return {
		role: "member",
		canDispatch: false,
		scope,
		chatId,
		senderId
	};
	const decision = checkUserAccess(config, senderId, await chatAdministratorsFor(trigger.channelId, meta?.senderId), trigger.channelId);
	return {
		role: decision.isAdmin ? "admin" : "member",
		canDispatch: decision.isAdmin,
		scope,
		chatId,
		senderId,
		...decision.account ? { account: decision.account } : {}
	};
}
/** 按触发自身的点名事实和话题订阅判强度；订阅状态每次现查，票可能在建票之后才挂上。 */
async function triggerStrength(trigger) {
	const thread = await db.thread.findById(trigger.threadId);
	if (isChatChannelId(trigger.channelId)) {
		const [authority, followers, self] = await Promise.all([
			resolveChatTriggerAuthority(trigger, thread ?? void 0),
			db.ticketThread.listFollowers(trigger.threadId),
			ownAccount(trigger)
		]);
		const subscribed = trigger.ref !== "passive_batch" && followers.some((row) => !CLOSED_TICKET_STATUS.has(row.status));
		const chatAdmin = authority?.canDispatch ?? false;
		return triggerStrengthOf({
			self,
			kind: trigger.kind,
			issue: false,
			human: Boolean(trigger.human),
			mentioned: Boolean(trigger.mentioned),
			subscribed,
			admin: chatAdmin
		});
	}
	const subscribed = (await db.ticketThread.listTicketIds(trigger.threadId)).length > 0;
	return triggerStrengthOf({
		self: await ownAccount(trigger),
		kind: trigger.kind,
		issue: thread?.kind === "issue",
		human: Boolean(trigger.human),
		mentioned: Boolean(trigger.mentioned),
		subscribed,
		admin: await isChannelAdministrator(trigger.channelId, trigger.actorName)
	});
}
/**
* 建票前的来源话题登记：auto 模式下把本地还没有记录、但形式合法的来源话题补成占位，
* 主编排不必等人到那条话题上补一句话。非 auto 保持原样，仍由建票侧拒绝未入库话题。
*/
async function registerMissingThreads(threadIds, inferred, threads = db.thread) {
	if (inferred !== "auto") return;
	const at = (/* @__PURE__ */ new Date()).toISOString();
	for (const id of new Set(threadIds)) {
		if (await threads.findById(id)) continue;
		const row = placeholderThread(id, at);
		if (row) await threads.recordPlaceholder(row);
	}
}
async function latestTriggerStrength(threadIds, triggerId) {
	let trigger = triggerId ? await db.trigger.findById(triggerId) : void 0;
	if (!triggerId) {
		const rows = (await Promise.all(threadIds.map((id) => db.trigger.listByThread(id, 20)))).flat();
		trigger = latestTrigger(rows);
		for (const row of rows) if (row.channelId === "ds-bot" && !row.human && (!trigger || row.at >= trigger.at)) trigger = row;
	}
	return trigger ? {
		strength: await triggerStrength(trigger),
		triggerId: trigger.id
	} : void 0;
}
const ARCHIVE_KEY_PREFIX = "chat_archive:";
const ROOM_META_KEY_PREFIX = "chat_meta:";
const KNOWN_MEMBERS_KEY = "chat_members";
const WATERMARK_KEY_PREFIX = "observer_watermark:";
const DISMISSED_KEY_PREFIX = "chat_dismissed:";
const OBSERVER_RUNS_KEY_PREFIX = "observer_runs:";
const OBSERVER_CRITERIA_CHANGES_KEY = "observer_criteria_changes";
const MAX_DISMISSED_REASON_LENGTH = 160;
const MAX_PREVIEW_LENGTH = 140;
const stateLocks = /* @__PURE__ */ new Map();
function serializeArchiveState(channelId, chatId, fn) {
	const lockKey = `${channelId}:${chatId}`;
	const task = (stateLocks.get(lockKey) ?? Promise.resolve()).then(fn);
	const barrier = task.then(() => void 0, () => void 0);
	stateLocks.set(lockKey, barrier);
	return task.finally(() => {
		if (stateLocks.get(lockKey) === barrier) stateLocks.delete(lockKey);
	});
}
function normalizeIso(value) {
	if (!value) return now();
	const numeric = Number(value);
	if (Number.isFinite(numeric) && numeric > 0) {
		const ms = numeric < 1e10 ? numeric * 1e3 : numeric;
		return new Date(ms).toISOString();
	}
	const parsed = Date.parse(value);
	return Number.isFinite(parsed) ? new Date(parsed).toISOString() : value;
}
function parseAttachmentRecords(value) {
	if (!Array.isArray(value)) return void 0;
	const records = [];
	for (const entry of value) {
		if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
		const obj = entry;
		const kind = obj.kind === "audio" || obj.kind === "video" ? obj.kind : "file";
		const fileName = typeof obj.fileName === "string" && obj.fileName.trim() ? obj.fileName.trim() : void 0;
		const mimeType = typeof obj.mimeType === "string" && obj.mimeType.trim() ? obj.mimeType.trim() : void 0;
		const size = typeof obj.size === "number" && Number.isFinite(obj.size) && obj.size >= 0 ? obj.size : void 0;
		const localPath = typeof obj.localPath === "string" && obj.localPath.trim() ? obj.localPath.trim() : void 0;
		const error = typeof obj.error === "string" && obj.error.trim() ? obj.error.trim() : void 0;
		if (!fileName && !localPath && !error) continue;
		records.push({
			kind,
			...fileName ? { fileName } : {},
			...mimeType ? { mimeType } : {},
			...size !== void 0 ? { size } : {},
			...localPath ? { localPath } : {},
			...error ? { error } : {}
		});
	}
	return records.length > 0 ? records : void 0;
}
function parseArchiveArray(raw) {
	try {
		const parsed = JSON.parse(raw);
		if (!Array.isArray(parsed)) return [];
		const items = [];
		for (const entry of parsed) {
			if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
			const obj = entry;
			if (typeof obj.messageId !== "string" || !obj.messageId || typeof obj.createdAt !== "string") continue;
			const attachments = parseAttachmentRecords(obj.attachments);
			items.push({
				messageId: obj.messageId,
				senderId: typeof obj.senderId === "string" ? obj.senderId : "",
				senderName: typeof obj.senderName === "string" ? obj.senderName : "",
				...typeof obj.isBot === "boolean" ? { isBot: obj.isBot } : {},
				...obj.scope === "group" || obj.scope === "direct" ? { scope: obj.scope } : {},
				...typeof obj.mentionedBot === "boolean" ? { mentionedBot: obj.mentionedBot } : {},
				...typeof obj.triggerId === "string" && obj.triggerId ? { triggerId: obj.triggerId } : {},
				...typeof obj.threadId === "string" && obj.threadId ? { threadId: obj.threadId } : {},
				...obj.kind === "notice" || obj.kind === "ask" || obj.kind === "approval" ? { kind: obj.kind } : {},
				text: typeof obj.text === "string" ? obj.text : "",
				createdAt: obj.createdAt,
				...typeof obj.replyToMessageId === "string" && obj.replyToMessageId ? { replyToMessageId: obj.replyToMessageId } : {},
				...typeof obj.rootId === "string" && obj.rootId ? { rootId: obj.rootId } : {},
				...typeof obj.parentId === "string" && obj.parentId ? { parentId: obj.parentId } : {},
				...typeof obj.url === "string" && obj.url ? { url: obj.url } : {},
				...Array.isArray(obj.imagePaths) ? { imagePaths: obj.imagePaths.filter((p) => typeof p === "string") } : {},
				...attachments ? { attachments } : {}
			});
		}
		return items;
	} catch {
		return [];
	}
}
async function readArchiveUnlocked(channelId, chatId) {
	const row = await db.sourceState.find(channelId, `${ARCHIVE_KEY_PREFIX}${chatId}`);
	if (!row) return [];
	return parseArchiveArray(row.value);
}
function mergeIntoArchive(existing, incoming, maxMessages) {
	const byId = /* @__PURE__ */ new Map();
	for (const item of existing) byId.set(item.messageId, item);
	for (const item of incoming) {
		if (!item.messageId) continue;
		const prior = byId.get(item.messageId);
		byId.set(item.messageId, {
			...prior,
			...item,
			createdAt: normalizeIso(item.createdAt)
		});
	}
	const sorted = [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.messageId.localeCompare(b.messageId));
	return sorted.length > maxMessages ? sorted.slice(sorted.length - maxMessages) : sorted;
}
async function readChatArchive(channelId, chatId) {
	return readArchiveUnlocked(channelId, chatId);
}
async function recordChatArchiveMessage(channelId, chatId, message, maxMessages = 400) {
	return recordChatArchiveBatch(channelId, chatId, [message], maxMessages);
}
async function recordChatArchiveBatch(channelId, chatId, messages, maxMessages = 400) {
	if (messages.length === 0) return readArchiveUnlocked(channelId, chatId);
	return serializeArchiveState(channelId, chatId, async () => {
		const next = mergeIntoArchive(await readArchiveUnlocked(channelId, chatId), messages, maxMessages);
		await db.sourceState.set(channelId, `${ARCHIVE_KEY_PREFIX}${chatId}`, JSON.stringify(next), now());
		return next;
	});
}
async function listArchivedChatIds(channelId) {
	const rows = await db.sourceState.listByChannel(channelId);
	const ids = [];
	for (const row of rows) {
		if (!row.name.startsWith(ARCHIVE_KEY_PREFIX)) continue;
		const chatId = row.name.slice(13).trim();
		if (chatId) ids.push(chatId);
	}
	return ids;
}
function parseRoomMeta(raw, fallbackChatId) {
	try {
		const parsed = JSON.parse(raw);
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return void 0;
		const obj = parsed;
		return {
			chatId: typeof obj.chatId === "string" && obj.chatId.trim() ? obj.chatId.trim() : fallbackChatId,
			scope: obj.scope === "direct" ? "direct" : "group",
			...typeof obj.title === "string" && obj.title.trim() ? { title: obj.title.trim() } : {},
			...typeof obj.lastMessageAt === "string" && obj.lastMessageAt ? { lastMessageAt: obj.lastMessageAt } : {},
			...typeof obj.lastMessagePreview === "string" && obj.lastMessagePreview ? { lastMessagePreview: obj.lastMessagePreview } : {},
			...typeof obj.lastSenderName === "string" && obj.lastSenderName ? { lastSenderName: obj.lastSenderName } : {}
		};
	} catch {
		return;
	}
}
async function readChatRoomMeta(channelId, chatId) {
	const row = await db.sourceState.find(channelId, `${ROOM_META_KEY_PREFIX}${chatId}`);
	if (!row) return void 0;
	return parseRoomMeta(row.value, chatId);
}
async function listChatRoomMetas(channelId) {
	const rows = await db.sourceState.listByChannel(channelId);
	const items = [];
	for (const row of rows) {
		if (!row.name.startsWith(ROOM_META_KEY_PREFIX)) continue;
		const chatId = row.name.slice(10);
		const parsed = parseRoomMeta(row.value, chatId);
		if (parsed) items.push(parsed);
	}
	return items;
}
async function recordChatRoomMeta(channelId, meta) {
	const chatId = meta.chatId.trim();
	return serializeArchiveState(channelId, `meta:${chatId}`, async () => {
		const existing = await readChatRoomMeta(channelId, chatId);
		const incomingAt = meta.lastMessageAt ? normalizeIso(meta.lastMessageAt) : void 0;
		const keepIncomingMessage = Boolean(incomingAt && (!existing?.lastMessageAt || incomingAt >= existing.lastMessageAt));
		const preview = meta.lastMessagePreview ? sanitizeChatText(meta.lastMessagePreview).replace(/\s+/g, " ").trim().slice(0, MAX_PREVIEW_LENGTH) : void 0;
		const incomingTitle = meta.title ? sanitizeChatTitle(meta.title) : "";
		const existingTitle = existing?.title ? sanitizeChatTitle(existing.title) : "";
		const merged = {
			chatId,
			scope: meta.scope ?? existing?.scope ?? "group",
			...incomingTitle || existingTitle ? { title: incomingTitle || existingTitle } : {},
			...keepIncomingMessage ? {
				lastMessageAt: incomingAt,
				...preview ? { lastMessagePreview: preview } : existing?.lastMessagePreview ? { lastMessagePreview: existing.lastMessagePreview } : {},
				...meta.lastSenderName?.trim() ? { lastSenderName: meta.lastSenderName.trim() } : existing?.lastSenderName ? { lastSenderName: existing.lastSenderName } : {}
			} : {
				...existing?.lastMessageAt ? { lastMessageAt: existing.lastMessageAt } : {},
				...existing?.lastMessagePreview ? { lastMessagePreview: existing.lastMessagePreview } : {},
				...existing?.lastSenderName ? { lastSenderName: existing.lastSenderName } : {}
			}
		};
		await db.sourceState.set(channelId, `${ROOM_META_KEY_PREFIX}${chatId}`, JSON.stringify(merged), now());
		return merged;
	});
}
function parseObserverRunArray(raw) {
	try {
		const parsed = JSON.parse(raw);
		if (!Array.isArray(parsed)) return [];
		const items = [];
		for (const entry of parsed) {
			if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
			const obj = entry;
			if (typeof obj.id !== "string" || typeof obj.channelId !== "string" || typeof obj.chatId !== "string" || typeof obj.startedAt !== "string" || typeof obj.finishedAt !== "string" || typeof obj.outcome !== "string") continue;
			items.push({
				id: obj.id,
				channelId: obj.channelId,
				chatId: obj.chatId,
				...typeof obj.chatTitle === "string" && obj.chatTitle ? { chatTitle: obj.chatTitle } : {},
				startedAt: obj.startedAt,
				finishedAt: obj.finishedAt,
				durationMs: typeof obj.durationMs === "number" && Number.isFinite(obj.durationMs) ? Math.max(0, Math.trunc(obj.durationMs)) : 0,
				triggerReason: [
					"count",
					"interval",
					"force_count",
					"force_wait",
					"manual"
				].includes(String(obj.triggerReason)) ? obj.triggerReason : "count",
				messageCount: typeof obj.messageCount === "number" && Number.isFinite(obj.messageCount) ? Math.max(0, Math.trunc(obj.messageCount)) : 0,
				...typeof obj.fromMessageId === "string" && obj.fromMessageId ? { fromMessageId: obj.fromMessageId } : {},
				...typeof obj.toMessageId === "string" && obj.toMessageId ? { toMessageId: obj.toMessageId } : {},
				...typeof obj.fromAt === "string" && obj.fromAt ? { fromAt: obj.fromAt } : {},
				...typeof obj.toAt === "string" && obj.toAt ? { toAt: obj.toAt } : {},
				...typeof obj.model === "string" && obj.model ? { model: obj.model } : {},
				outcome: [
					"ignore",
					"notify",
					"suppressed",
					"error"
				].includes(obj.outcome) ? obj.outcome : "ignore",
				...obj.verdict === "ignore" || obj.verdict === "notify" ? { verdict: obj.verdict } : {},
				...obj.urgency === "normal" || obj.urgency === "urgent" ? { urgency: obj.urgency } : {},
				...typeof obj.suppressionReason === "string" && obj.suppressionReason ? { suppressionReason: obj.suppressionReason } : {},
				...typeof obj.title === "string" && obj.title ? { title: obj.title } : {},
				...typeof obj.summary === "string" && obj.summary ? { summary: obj.summary } : {},
				...Array.isArray(obj.keyQuotes) ? { keyQuotes: obj.keyQuotes.filter((q) => typeof q === "string") } : {},
				reason: typeof obj.reason === "string" ? obj.reason : "",
				...typeof obj.triggerId === "string" && obj.triggerId ? { triggerId: obj.triggerId } : {},
				...typeof obj.threadId === "string" && obj.threadId ? { threadId: obj.threadId } : {},
				...typeof obj.error === "string" && obj.error ? { error: obj.error } : {}
			});
		}
		return items;
	} catch {
		return [];
	}
}
async function readObserverRunsUnlocked(channelId, chatId) {
	const row = await db.sourceState.find(channelId, `${OBSERVER_RUNS_KEY_PREFIX}${chatId}`);
	if (!row) return [];
	return parseObserverRunArray(row.value);
}
async function recordObserverRun(channelId, chatId, run, maxRuns = 100) {
	return serializeArchiveState(channelId, `runs:${chatId}`, async () => {
		const next = [...(await readObserverRunsUnlocked(channelId, chatId)).filter((item) => item.id !== run.id), run].sort((a, b) => a.startedAt.localeCompare(b.startedAt));
		const trimmed = next.length > maxRuns ? next.slice(next.length - maxRuns) : next;
		await db.sourceState.set(channelId, `${OBSERVER_RUNS_KEY_PREFIX}${chatId}`, JSON.stringify(trimmed), now());
		return trimmed;
	});
}
async function readObserverRuns(channelId, chatId, limit = 100) {
	const desc = [...await readObserverRunsUnlocked(channelId, chatId)].reverse();
	return limit > 0 ? desc.slice(0, limit) : desc;
}
async function listRecentObserverRuns(channelId, limit = 20) {
	const rows = await db.sourceState.listByChannel(channelId);
	const all = [];
	for (const row of rows) {
		if (!row.name.startsWith(OBSERVER_RUNS_KEY_PREFIX)) continue;
		all.push(...parseObserverRunArray(row.value));
	}
	all.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
	return limit > 0 ? all.slice(0, limit) : all;
}
function parsePartialCriteria(raw) {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
	const obj = raw;
	const out = {};
	if (typeof obj.instructions === "string") out.instructions = obj.instructions;
	if (Array.isArray(obj.focusTopics)) out.focusTopics = obj.focusTopics.filter((item) => typeof item === "string");
	if (Array.isArray(obj.ignoreTopics)) out.ignoreTopics = obj.ignoreTopics.filter((item) => typeof item === "string");
	return out;
}
function parseCriteriaChangeArray(raw) {
	try {
		const parsed = JSON.parse(raw);
		if (!Array.isArray(parsed)) return [];
		const items = [];
		for (const entry of parsed) {
			if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
			const obj = entry;
			if (typeof obj.id !== "string" || typeof obj.channelId !== "string" || typeof obj.at !== "string") continue;
			items.push({
				id: obj.id,
				channelId: obj.channelId,
				...typeof obj.chatId === "string" && obj.chatId ? { chatId: obj.chatId } : {},
				scope: obj.scope === "group" ? "group" : "channel",
				actor: obj.actor === "orchestrator" || obj.actor === "main" ? "orchestrator" : "human",
				reason: typeof obj.reason === "string" ? obj.reason : "",
				at: obj.at,
				before: parsePartialCriteria(obj.before),
				after: parsePartialCriteria(obj.after)
			});
		}
		return items;
	} catch {
		return [];
	}
}
async function recordObserverCriteriaChange(channelId, record, maxRecords = 50) {
	return serializeArchiveState(channelId, "criteria_changes", async () => {
		const row = await db.sourceState.find(channelId, OBSERVER_CRITERIA_CHANGES_KEY);
		const next = [...(row ? parseCriteriaChangeArray(row.value) : []).filter((item) => item.id !== record.id), record].sort((a, b) => a.at.localeCompare(b.at));
		const trimmed = next.length > maxRecords ? next.slice(next.length - maxRecords) : next;
		await db.sourceState.set(channelId, OBSERVER_CRITERIA_CHANGES_KEY, JSON.stringify(trimmed), now());
		return trimmed;
	});
}
async function readObserverCriteriaChanges(channelId, chatId, limit = 50) {
	const row = await db.sourceState.find(channelId, OBSERVER_CRITERIA_CHANGES_KEY);
	if (!row) return [];
	const items = parseCriteriaChangeArray(row.value);
	const target = chatId?.trim();
	const desc = [...target ? items.filter((item) => item.scope === "channel" || item.chatId === target) : items].reverse();
	return limit > 0 ? desc.slice(0, limit) : desc;
}
function parseWatermark(raw) {
	try {
		const parsed = JSON.parse(raw);
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return void 0;
		const obj = parsed;
		if (typeof obj.lastMessageId !== "string" || typeof obj.lastAt !== "string") return void 0;
		const tail = Array.isArray(obj.tail) ? obj.tail.slice(-2) : [];
		return {
			lastMessageId: obj.lastMessageId,
			lastAt: obj.lastAt,
			tail
		};
	} catch {
		return;
	}
}
async function readWatermarkUnlocked(channelId, chatId) {
	const row = await db.sourceState.find(channelId, `${WATERMARK_KEY_PREFIX}${chatId}`);
	if (!row) return void 0;
	return parseWatermark(row.value);
}
async function readObserverWatermark(channelId, chatId) {
	return readWatermarkUnlocked(channelId, chatId);
}
async function advanceObserverWatermark(channelId, chatId, messages) {
	if (messages.length === 0) return readWatermarkUnlocked(channelId, chatId);
	return serializeArchiveState(channelId, chatId, async () => {
		const current = await readWatermarkUnlocked(channelId, chatId);
		const byId = /* @__PURE__ */ new Map();
		for (const item of current?.tail ?? []) byId.set(item.messageId, item);
		for (const item of messages) if (item.messageId) byId.set(item.messageId, {
			...item,
			createdAt: normalizeIso(item.createdAt)
		});
		const combined = [...byId.values()].sort((a, b) => normalizeIso(a.createdAt).localeCompare(normalizeIso(b.createdAt)) || a.messageId.localeCompare(b.messageId));
		const last = combined.at(-1);
		if (!last) return current;
		const watermark = {
			lastMessageId: last.messageId,
			lastAt: normalizeIso(last.createdAt),
			tail: combined.slice(-2)
		};
		await db.sourceState.set(channelId, `${WATERMARK_KEY_PREFIX}${chatId}`, JSON.stringify(watermark), now());
		return watermark;
	});
}
function parseDismissedRanges(raw) {
	try {
		const parsed = JSON.parse(raw);
		if (!Array.isArray(parsed)) return [];
		const ranges = [];
		for (const entry of parsed) {
			if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
			const obj = entry;
			if (typeof obj.fromMessageId !== "string" || typeof obj.toMessageId !== "string" || typeof obj.fromAt !== "string" || typeof obj.toAt !== "string" || typeof obj.count !== "number" || typeof obj.reason !== "string") continue;
			ranges.push({
				fromMessageId: obj.fromMessageId,
				toMessageId: obj.toMessageId,
				fromAt: obj.fromAt,
				toAt: obj.toAt,
				count: obj.count,
				reason: obj.reason
			});
		}
		return ranges;
	} catch {
		return [];
	}
}
async function readDismissedUnlocked(channelId, chatId) {
	const row = await db.sourceState.find(channelId, `${DISMISSED_KEY_PREFIX}${chatId}`);
	if (!row) return [];
	return parseDismissedRanges(row.value);
}
function mergeDismissedReasons(left, right) {
	const a = left.trim();
	const b = right.trim();
	if (!b || a === b || a.includes(b)) return a || "无关闲聊";
	if (!a || b.includes(a)) return b;
	const combined = `${a}；${b}`;
	return combined.length > MAX_DISMISSED_REASON_LENGTH ? `${combined.slice(0, 159)}…` : combined;
}
function areDismissedRangesAdjacent(prev, next, archive) {
	const prevEndIdx = archive.findIndex((item) => item.messageId === prev.toMessageId);
	const nextStartIdx = archive.findIndex((item) => item.messageId === next.fromMessageId);
	if (prevEndIdx >= 0 && nextStartIdx >= 0) return nextStartIdx === prevEndIdx + 1;
	if (next.fromAt < prev.toAt) return false;
	return !archive.some((item) => item.messageId !== prev.toMessageId && item.messageId !== next.fromMessageId && item.createdAt >= prev.toAt && item.createdAt <= next.fromAt);
}
async function readDismissedRanges(channelId, chatId) {
	return readDismissedUnlocked(channelId, chatId);
}
async function recordDismissedChitchat(channelId, chatId, messages, reason) {
	const valid = messages.filter((item) => Boolean(item.messageId));
	if (valid.length === 0) return readDismissedUnlocked(channelId, chatId);
	return serializeArchiveState(channelId, chatId, async () => {
		const [existing, archive] = await Promise.all([readDismissedUnlocked(channelId, chatId), readArchiveUnlocked(channelId, chatId)]);
		const sorted = [...valid].sort((a, b) => normalizeIso(a.createdAt).localeCompare(normalizeIso(b.createdAt)) || a.messageId.localeCompare(b.messageId));
		const first = sorted[0];
		const last = sorted.at(-1);
		const incoming = {
			fromMessageId: first.messageId,
			toMessageId: last.messageId,
			fromAt: normalizeIso(first.createdAt),
			toAt: normalizeIso(last.createdAt),
			count: sorted.length,
			reason: (reason.trim() || "无关闲聊").slice(0, MAX_DISMISSED_REASON_LENGTH)
		};
		if (existing.some((r) => r.fromMessageId === incoming.fromMessageId && r.toMessageId === incoming.toMessageId)) return existing;
		if (archive.length > 0) {
			const inStart = archive.findIndex((item) => item.messageId === incoming.fromMessageId);
			const inEnd = archive.findIndex((item) => item.messageId === incoming.toMessageId);
			if (inStart >= 0 && inEnd >= inStart) {
				if (existing.some((r) => {
					const rStart = archive.findIndex((item) => item.messageId === r.fromMessageId);
					const rEnd = archive.findIndex((item) => item.messageId === r.toMessageId);
					return rStart >= 0 && rEnd >= rStart && inStart >= rStart && inEnd <= rEnd;
				})) return existing;
			}
		}
		const prev = existing.at(-1);
		let nextRanges;
		if (prev && areDismissedRangesAdjacent(prev, incoming, archive)) {
			const coalesced = {
				fromMessageId: prev.fromMessageId,
				toMessageId: incoming.toMessageId,
				fromAt: prev.fromAt <= incoming.fromAt ? prev.fromAt : incoming.fromAt,
				toAt: prev.toAt >= incoming.toAt ? prev.toAt : incoming.toAt,
				count: prev.count + incoming.count,
				reason: mergeDismissedReasons(prev.reason, incoming.reason)
			};
			nextRanges = [...existing.slice(0, -1), coalesced];
		} else nextRanges = [...existing, incoming];
		if (nextRanges.length > 100) nextRanges = nextRanges.slice(nextRanges.length - 100);
		await db.sourceState.set(channelId, `${DISMISSED_KEY_PREFIX}${chatId}`, JSON.stringify(nextRanges), now());
		return nextRanges;
	});
}
function compileSafeSearchRegex(pattern) {
	if (typeof pattern !== "string" || pattern.trim().length === 0 || pattern.length > 200) throw new ChannelError("invalid_regex", void 0, void 0, `搜索正则不能为空且长度不得超过 200 字符`);
	try {
		return new RegExp(pattern, "iu");
	} catch (error) {
		throw new ChannelError("invalid_regex", void 0, void 0, error instanceof Error ? error.message : "无效的正则表达式");
	}
}
function formatChatMessageBody(message) {
	const imagePaths = "imagePaths" in message ? message.imagePaths : void 0;
	const attachments = "attachments" in message ? message.attachments : void 0;
	const lines = [...imagePaths?.length ? imagePaths.map((path) => `[图片附件: ${path}]`) : [], formatAttachmentLines(attachments)].filter(Boolean);
	if (lines.length === 0) return message.text;
	return message.text.trim() ? `${message.text}\n${lines.join("\n")}` : lines.join("\n");
}
function toChannelItem(message, fallbackUrl) {
	const ts = normalizeIso(message.createdAt);
	const replyTo = message.replyToMessageId ?? message.parentId;
	return {
		id: message.messageId,
		kind: "message",
		actor: message.senderName || message.senderId,
		body: formatChatMessageBody(message),
		url: message.url ?? fallbackUrl,
		createdAt: ts,
		updatedAt: ts,
		...replyTo ? { replyTo } : {}
	};
}
function mapDismissedIndices(messages, dismissedRanges) {
	const indexToRange = /* @__PURE__ */ new Map();
	if (messages.length === 0 || dismissedRanges.length === 0) return indexToRange;
	const idToIndex = /* @__PURE__ */ new Map();
	messages.forEach((msg, idx) => {
		idToIndex.set(msg.messageId, idx);
	});
	for (const range of dismissedRanges) {
		const fromIdx = idToIndex.get(range.fromMessageId);
		const toIdx = idToIndex.get(range.toMessageId);
		if (fromIdx !== void 0 && toIdx !== void 0 && toIdx >= fromIdx) {
			for (let i = fromIdx; i <= toIdx; i++) indexToRange.set(i, range);
			continue;
		}
		if (fromIdx === void 0 && toIdx !== void 0) {
			for (let i = 0; i <= toIdx; i++) {
				const ts = normalizeIso(messages[i].createdAt);
				if (ts >= range.fromAt && ts <= range.toAt) indexToRange.set(i, range);
			}
			indexToRange.set(toIdx, range);
			continue;
		}
		if (fromIdx !== void 0 && toIdx === void 0) {
			indexToRange.set(fromIdx, range);
			for (let i = fromIdx + 1; i < messages.length; i++) {
				const ts = normalizeIso(messages[i].createdAt);
				if (ts >= range.fromAt && ts <= range.toAt) indexToRange.set(i, range);
			}
		}
	}
	return indexToRange;
}
function renderChatHistoryItems(messages, dismissedRanges, options) {
	const includeDismissed = Boolean(options?.includeDismissed);
	const fallbackUrl = options?.fallbackUrl ?? "";
	const regex = options?.pattern !== void 0 ? compileSafeSearchRegex(options.pattern) : null;
	const dismissedByIndex = mapDismissedIndices(messages, dismissedRanges);
	if (regex) {
		const matched = [];
		for (let i = 0; i < messages.length; i++) {
			if (!includeDismissed && dismissedByIndex.has(i)) continue;
			const msg = messages[i];
			const body = formatChatMessageBody(msg);
			const actor = msg.senderName || msg.senderId;
			if (regex.test(body) || regex.test(actor)) matched.push(toChannelItem(msg, fallbackUrl));
		}
		return matched;
	}
	if (includeDismissed) return messages.map((msg) => toChannelItem(msg, fallbackUrl));
	const items = [];
	let i = 0;
	while (i < messages.length) {
		if (!dismissedByIndex.get(i)) {
			items.push(toChannelItem(messages[i], fallbackUrl));
			i += 1;
			continue;
		}
		const startIdx = i;
		const distinctRanges = [];
		const seenRanges = /* @__PURE__ */ new Set();
		while (i < messages.length && dismissedByIndex.has(i)) {
			const r = dismissedByIndex.get(i);
			if (!seenRanges.has(r)) {
				seenRanges.add(r);
				distinctRanges.push(r);
			}
			i += 1;
		}
		const endIdx = i - 1;
		const runCount = endIdx - startIdx + 1;
		const rangeCount = distinctRanges.reduce((sum, item) => sum + item.count, 0);
		const skippedCount = Math.max(runCount, rangeCount);
		const firstMsg = messages[startIdx];
		const lastMsg = messages[endIdx];
		const fromAt = distinctRanges[0]?.fromAt ?? normalizeIso(firstMsg.createdAt);
		const toAt = distinctRanges.at(-1)?.toAt ?? normalizeIso(lastMsg.createdAt);
		let mergedReason = "";
		for (const r of distinctRanges) mergedReason = mergedReason ? mergeDismissedReasons(mergedReason, r.reason) : r.reason;
		const reason = mergedReason || "无关闲聊";
		items.push({
			id: `dismissed:${firstMsg.messageId}:${lastMsg.messageId}`,
			kind: "message",
			actor: "observer",
			body: `[已跳过 ${skippedCount} 条闲聊消息（${fromAt} ~ ${toAt}）：${reason}]`,
			url: fallbackUrl,
			createdAt: normalizeIso(fromAt),
			updatedAt: normalizeIso(toAt)
		});
	}
	return items;
}
function parseKnownMembers(raw) {
	try {
		const parsed = JSON.parse(raw);
		if (!Array.isArray(parsed)) return [];
		const items = [];
		for (const entry of parsed) {
			if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
			const obj = entry;
			const senderId = typeof obj.senderId === "string" ? obj.senderId.trim() : "";
			const chatId = typeof obj.chatId === "string" ? obj.chatId.trim() : "";
			if (!senderId || !chatId) continue;
			const senderName = typeof obj.senderName === "string" && obj.senderName.trim() ? obj.senderName.trim() : senderId;
			const scope = obj.scope === "direct" ? "direct" : "group";
			const lastSeenAt = typeof obj.lastSeenAt === "string" && obj.lastSeenAt ? obj.lastSeenAt : now();
			const lastDroppedReason = obj.lastDroppedReason === "user_denied" || obj.lastDroppedReason === "user_not_allowed" ? obj.lastDroppedReason : void 0;
			items.push({
				senderId,
				senderName,
				scope,
				chatId,
				...typeof obj.chatTitle === "string" && obj.chatTitle.trim() ? { chatTitle: obj.chatTitle.trim() } : {},
				lastSeenAt,
				...lastDroppedReason ? { lastDroppedReason } : {}
			});
		}
		return items;
	} catch {
		return [];
	}
}
function mergeKnownMember(existing, incoming) {
	const incomingAt = normalizeIso(incoming.lastSeenAt);
	const incomingName = incoming.senderName.trim() || incoming.senderId;
	const incomingIsFallbackName = incomingName === incoming.senderId;
	const existingHasRealName = Boolean(existing && existing.senderName && existing.senderName !== existing.senderId);
	const senderName = incomingIsFallbackName && existingHasRealName ? existing.senderName : incomingName;
	const isNewer = !existing || incomingAt >= existing.lastSeenAt;
	const chatId = isNewer ? incoming.chatId : existing.chatId;
	const scope = isNewer ? incoming.scope : existing.scope;
	const chatTitle = (isNewer ? incoming.chatTitle?.trim() : void 0) || (chatId === existing?.chatId ? existing?.chatTitle : void 0) || incoming.chatTitle?.trim() || existing?.chatTitle;
	return {
		senderId: incoming.senderId,
		senderName,
		scope,
		chatId,
		...chatTitle ? { chatTitle } : {},
		lastSeenAt: isNewer ? incomingAt : existing.lastSeenAt,
		...isNewer ? incoming.lastDroppedReason ? { lastDroppedReason: incoming.lastDroppedReason } : {} : existing.lastDroppedReason ? { lastDroppedReason: existing.lastDroppedReason } : {}
	};
}
async function recordChatKnownMember(channelId, member, maxMembers = 500) {
	const senderId = member.senderId.trim();
	const chatId = member.chatId.trim();
	if (!senderId || !chatId) return [];
	return serializeArchiveState(channelId, "known_members", async () => {
		const row = await db.sourceState.find(channelId, KNOWN_MEMBERS_KEY);
		const current = row ? parseKnownMembers(row.value) : [];
		const byId = /* @__PURE__ */ new Map();
		for (const item of current) byId.set(item.senderId.toLowerCase(), item);
		const key = senderId.toLowerCase();
		const merged = mergeKnownMember(byId.get(key), {
			...member,
			senderId,
			chatId
		});
		byId.set(key, merged);
		const sorted = [...byId.values()].sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt) || a.senderId.localeCompare(b.senderId));
		const trimmed = sorted.length > maxMembers ? sorted.slice(0, maxMembers) : sorted;
		await db.sourceState.set(channelId, KNOWN_MEMBERS_KEY, JSON.stringify(trimmed), now());
		return trimmed;
	});
}
async function readChatKnownMembers(channelId) {
	const rows = await db.sourceState.listByChannel(channelId);
	const roomMetaById = /* @__PURE__ */ new Map();
	const byId = /* @__PURE__ */ new Map();
	for (const row of rows) if (row.name.startsWith(ROOM_META_KEY_PREFIX)) {
		const chatId = row.name.slice(10);
		const meta = parseRoomMeta(row.value, chatId);
		if (meta) roomMetaById.set(chatId, meta);
	}
	for (const row of rows) if (row.name === KNOWN_MEMBERS_KEY) for (const item of parseKnownMembers(row.value)) {
		const meta = roomMetaById.get(item.chatId);
		byId.set(item.senderId.toLowerCase(), {
			...item,
			...!item.chatTitle && meta?.title ? { chatTitle: meta.title } : {}
		});
	}
	for (const row of rows) {
		if (!row.name.startsWith(ARCHIVE_KEY_PREFIX)) continue;
		const chatId = row.name.slice(13).trim();
		if (!chatId) continue;
		const meta = roomMetaById.get(chatId);
		for (const msg of parseArchiveArray(row.value)) {
			if (msg.isBot || !msg.senderId.trim()) continue;
			const senderId = msg.senderId.trim();
			const key = senderId.toLowerCase();
			const candidate = {
				senderId,
				senderName: msg.senderName.trim() || senderId,
				scope: msg.scope ?? meta?.scope ?? "group",
				chatId,
				...meta?.title ? { chatTitle: meta.title } : {},
				lastSeenAt: normalizeIso(msg.createdAt)
			};
			byId.set(key, mergeKnownMember(byId.get(key), candidate));
		}
	}
	return [...byId.values()].sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt) || a.senderId.localeCompare(b.senderId));
}
// src/service/chat-environment.ts
const CHAT_ORDER = [
	"ds-bot",
	"qq",
	"feishu",
	"wechat"
];
const sessionStates = /* @__PURE__ */ new Map();
const workerContexts = /* @__PURE__ */ new Map();
let fullEnvironment;
let fullSignature = "";
let revision = 0;
let refreshing;
function groupKey(channelId, chatId) {
	return `${channelId}:${chatId}`;
}
function targetHandle(channelId, type, id) {
	return `tgt_${type}_${createHash("sha256").update(`${channelId}:${type}:${id}`).digest("hex").slice(0, 12)}`;
}
function makeTarget(channelId, type, id, name, unavailable = false) {
	return {
		target: targetHandle(channelId, type, id),
		channelId,
		targetType: type,
		targetId: id,
		name,
		...unavailable ? { unavailable: true } : {}
	};
}
function identityKey(identity) {
	return [
		identity.role,
		identity.projectId ?? "",
		identity.ticketId ?? "",
		identity.supervisorId ?? ""
	].join(":");
}
async function readChatConfig(id) {
	try {
		let key = `chat-config:${id}.json`;
		if (id === "ds-bot") {
			const meta = await readDsConfiguration();
			key = `chat-config:ds-bot:${encodeURIComponent(meta.providerId)}.json`;
		}
		const config = normalizeChatConfig(await storage.getItem(key));
		return id === "ds-bot" ? sanitizeDsBotConfig(config) : config;
	} catch {
		return id === "ds-bot" ? sanitizeDsBotConfig(normalizeChatConfig(null)) : normalizeChatConfig(null);
	}
}
async function readDsConfiguration() {
	const row = await db.sourceState.find("ds-bot", "configuration");
	if (!row) return {
		providerId: "",
		meshBot: false
	};
	try {
		const value = JSON.parse(row.value);
		if (value && typeof value === "object" && !Array.isArray(value)) {
			const record = value;
			return {
				providerId: typeof record.providerId === "string" ? record.providerId : "",
				meshBot: record.meshBot === true
			};
		}
	} catch {}
	return {
		providerId: "",
		meshBot: false
	};
}
function isGeneratedGroupTitle(channelId, value) {
	if (!value) return false;
	const trimmed = value.trim();
	const label = formatChannelName(channelId);
	return !trimmed || trimmed === label || new RegExp(`^(?:${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})群聊(?:[：:]|$)`).test(trimmed);
}
function groupName(value, channelId) {
	if (!value) return;
	const clean = sanitizeChatTitle(value);
	if (!clean || isGeneratedGroupTitle(channelId, clean)) return;
	return clean;
}
function botLabel(bot) {
	const tags = [
		bot.main ? "main" : void 0,
		bot.self ? "self" : void 0,
		bot.role && bot.role !== "main" ? bot.role : void 0
	].filter((tag) => Boolean(tag));
	return `${bot.name}${tags.length ? ` (${tags.join(", ")})` : ""}`;
}
function describeBot(bot) {
	return `${botLabel(bot)} target: ${bot.target}`;
}
async function buildFullEnvironment() {
	const [rows, projects] = await Promise.all([db.channel.listAll(), db.project.listAll()]);
	const dsMeta = await readDsConfiguration();
	const channelIds = [.../* @__PURE__ */ new Set([...CHAT_ORDER, ...listChatChannelIds()])];
	const channels = [];
	const threadsByChannel = /* @__PURE__ */ new Map();
	const configs = /* @__PURE__ */ new Map();
	await Promise.all(channelIds.map(async (id) => {
		const [threads, config] = await Promise.all([db.thread.listByChannel(id), readChatConfig(id)]);
		threadsByChannel.set(id, threads);
		configs.set(id, config);
	}));
	for (const id of channelIds) {
		const row = rows.find((item) => item.id === id);
		const config = configs.get(id);
		const threads = threadsByChannel.get(id) ?? [];
		const privateOnly = isPrivateChatChannel(id);
		const enabled = Boolean(row?.enabled) && (id !== "ds-bot" || Boolean(dsMeta.meshBot && dsMeta.providerId));
		const channel = {
			id,
			name: row?.name ?? formatChannelName(id),
			enabled,
			privateOnly
		};
		if (id === "ds-bot") {
			if (!enabled) channel.dsBot = {
				self: null,
				admin: null,
				bots: /* @__PURE__ */ new Map(),
				groups: /* @__PURE__ */ new Map()
			};
			else {
				const botId = dsMeta.providerId || listDsBots()[0]?.botId;
				const directory = botId ? readDsBotDirectory(botId) : void 0;
				if (!directory) channel.dsBot = {
					self: null,
					admin: null,
					bots: null,
					groups: null,
					unavailable: true
				};
				else {
					const bots = /* @__PURE__ */ new Map();
					for (const bot of directory.bots) bots.set(bot.id, {
						...makeTarget("ds-bot", "bot", bot.id, bot.name),
						targetType: "bot",
						id: bot.id,
						name: bot.name,
						...bot.role ? { role: bot.role } : {},
						self: bot.self,
						main: bot.main,
						memberGroupKeys: /* @__PURE__ */ new Set()
					});
					const groups = /* @__PURE__ */ new Map();
					for (const group of directory.groups) {
						const key = groupKey("ds-bot", group.chatId);
						const target = makeTarget("ds-bot", "group", group.chatId, group.name);
						const members = group.members.map((member) => ({
							id: member.id,
							name: member.name,
							...member.role ? { role: member.role } : {},
							self: member.self,
							admin: member.admin
						}));
						for (const member of members) bots.get(member.id)?.memberGroupKeys.add(key);
						groups.set(key, {
							...target,
							targetType: "group",
							chatId: group.chatId,
							roomId: group.roomId,
							...group.adminId !== void 0 ? { adminId: group.adminId } : {},
							...group.adminName !== void 0 ? { adminName: group.adminName } : {},
							members,
							rosterComplete: group.rosterComplete,
							key,
							projectIds: /* @__PURE__ */ new Set(),
							threadIds: /* @__PURE__ */ new Set(),
							directories: group.directories
						});
					}
					channel.dsBot = {
						self: directory.self.name,
						admin: directory.adminName ?? null,
						bots,
						groups
					};
				}
			}
		} else {
			const groups = /* @__PURE__ */ new Map();
			if (!privateOnly) {
				const names = /* @__PURE__ */ new Map();
				const defaults = /* @__PURE__ */ new Map();
				for (const group of config.groups) {
					const chatId = group.chatId.trim();
					if (!chatId) continue;
					names.set(chatId, groupName(group.name, id));
					if (group.defaultProjectId) defaults.set(chatId, group.defaultProjectId);
				}
				for (const meta of await listChatRoomMetas(id)) {
					if (meta.scope !== "group") continue;
					const clean = groupName(meta.title, id);
					if (clean && !names.get(meta.chatId)) names.set(meta.chatId, clean);
					else if (!names.has(meta.chatId)) names.set(meta.chatId, void 0);
				}
				for (const thread of threads) {
					if (thread.kind !== "chat") continue;
					const { scope, chatId } = extractChatScopeAndId(id, thread.refId);
					if (scope !== "group") continue;
					const clean = groupName(thread.title, id);
					if (clean && !names.get(chatId)) names.set(chatId, clean);
					else if (!names.has(chatId)) names.set(chatId, void 0);
				}
				for (const [chatId, name] of names) {
					const key = groupKey(id, chatId);
					const unavailable = !name;
					groups.set(key, {
						...makeTarget(id, "group", chatId, name ?? "unavailable", unavailable),
						targetType: "group",
						chatId,
						name: name ?? "unavailable",
						...unavailable ? { unavailable: true } : {},
						key,
						projectIds: /* @__PURE__ */ new Set(),
						threadIds: /* @__PURE__ */ new Set(),
						directories: [],
						...defaults.has(chatId) ? { defaultProjectId: defaults.get(chatId) } : {},
						members: null
					});
				}
			}
			channel.groups = groups;
		}
		channels.push(channel);
	}
	const allChatThreads = channels.flatMap((channel) => (threadsByChannel.get(channel.id) ?? []).filter((thread) => thread.kind === "chat"));
	const linksByThread = /* @__PURE__ */ new Map();
	await Promise.all(allChatThreads.map(async (thread) => {
		linksByThread.set(thread.id, await db.ticketThread.listByThread(thread.id));
	}));
	const ticketIds = [...new Set([...linksByThread.values()].flat().map((link) => link.ticketId))];
	const ticketRows = await Promise.all(ticketIds.map((id) => db.ticket.findById(id)));
	const ticketProject = /* @__PURE__ */ new Map();
	for (const ticket of ticketRows) if (ticket) ticketProject.set(ticket.id, ticket.projectId);
	for (const channel of channels) {
		const groups = channel.dsBot?.groups ?? channel.groups;
		if (!groups) continue;
		const config = configs.get(channel.id);
		for (const group of groups.values()) {
			if (group.defaultProjectId) group.projectIds.add(group.defaultProjectId);
			if (channel.id === "ds-bot" && group.directories.length) {
				for (const project of projects) if (project.enabled && isAbsolute(project.directory) && group.directories.some((dir) => isAbsolute(dir) && relative(dir, project.directory) === "")) group.projectIds.add(project.id);
			}
			for (const thread of allChatThreads) {
				if (thread.channelId !== channel.id) continue;
				const { scope, chatId } = extractChatScopeAndId(channel.id, thread.refId);
				if (scope !== "group" || chatId !== group.chatId) continue;
				group.threadIds.add(thread.id);
				if (thread.projectId) group.projectIds.add(thread.projectId);
				for (const link of linksByThread.get(thread.id) ?? []) {
					const projectId = ticketProject.get(link.ticketId);
					if (projectId) group.projectIds.add(projectId);
				}
			}
			const override = config.groups.find((item) => item.chatId === group.chatId);
			if (override?.defaultProjectId) group.projectIds.add(override.defaultProjectId);
		}
	}
	return { channels };
}
function fullSignatureOf(environment) {
	return JSON.stringify(environment.channels.map((channel) => ({
		id: channel.id,
		name: channel.name,
		enabled: channel.enabled,
		privateOnly: channel.privateOnly,
		dsBot: channel.dsBot && {
			self: channel.dsBot.self,
			admin: channel.dsBot.admin,
			unavailable: channel.dsBot.unavailable ?? false,
			bots: channel.dsBot.bots && [...channel.dsBot.bots.values()].map((bot) => [
				bot.id,
				bot.name,
				bot.role ?? "",
				bot.self,
				bot.main,
				bot.target
			]),
			groups: channel.dsBot.groups && [...channel.dsBot.groups.values()].map((group) => [
				group.key,
				group.name,
				group.target,
				group.unavailable ?? false,
				group.adminId ?? "",
				group.adminName ?? "",
				group.rosterComplete ?? true,
				(group.members ?? []).map((member) => [
					member.id,
					member.name,
					member.role ?? "",
					member.self,
					member.admin
				]),
				[...group.projectIds].sort(),
				[...group.threadIds].sort(),
				group.defaultProjectId ?? ""
			])
		},
		groups: channel.groups && [...channel.groups.values()].map((group) => [
			group.key,
			group.name,
			group.target,
			group.unavailable ?? false,
			[...group.projectIds].sort(),
			[...group.threadIds].sort(),
			group.defaultProjectId ?? ""
		])
	})));
}
async function refreshFull() {
	if (refreshing) return refreshing;
	refreshing = (async () => {
		const next = await buildFullEnvironment();
		const signature = fullSignatureOf(next);
		if (!fullEnvironment) {
			fullEnvironment = next;
			fullSignature = signature;
			revision = Math.max(revision, 1);
		} else if (signature !== fullSignature) {
			fullEnvironment = next;
			fullSignature = signature;
			revision++;
		}
		return fullEnvironment;
	})().finally(() => {
		refreshing = void 0;
	});
	return refreshing;
}
function bumpRevision() {
	revision++;
	return revision;
}
async function visibilityScope(identity) {
	if (identity.role === "orchestrator") return {};
	if (identity.role === "manager") return identity.projectId ? { projects: /* @__PURE__ */ new Set([identity.projectId]) } : { projects: /* @__PURE__ */ new Set() };
	if (identity.role === "worker") return identity.ticketId ? { threads: new Set((await db.ticketThread.listByTicket(identity.ticketId)).map((link) => link.threadId)) } : { threads: /* @__PURE__ */ new Set() };
	if (identity.role === "supervisor" && identity.supervisorId) {
		const links = await db.supervisorTicket.listBySupervisor(identity.supervisorId);
		const tickets = await Promise.all(links.map((link) => db.ticket.findById(link.ticketId)));
		return { projects: new Set(tickets.flatMap((ticket) => ticket ? [ticket.projectId] : [])) };
	}
	return {
		projects: /* @__PURE__ */ new Set(),
		threads: /* @__PURE__ */ new Set()
	};
}
function visibleGroup(group, identity, scope) {
	if (identity.role === "orchestrator") return true;
	if (scope.threads) return [...group.threadIds].some((threadId) => scope.threads.has(threadId));
	if (scope.projects) return [...group.projectIds].some((projectId) => scope.projects.has(projectId));
	return false;
}
async function visibleEnvironment(full, identity, currentRevision) {
	const scope = await visibilityScope(identity);
	const channels = [];
	const targets = [];
	for (const channel of full.channels) {
		if (!channel.enabled) {
			channels.push({
				id: channel.id,
				name: channel.name,
				enabled: false,
				...channel.privateOnly ? { privateOnly: true } : {}
			});
			continue;
		}
		if (channel.dsBot) {
			if (!channel.dsBot.bots || !channel.dsBot.groups) {
				channels.push({
					id: channel.id,
					name: channel.name,
					enabled: true,
					dsBot: {
						self: channel.dsBot.self,
						admin: channel.dsBot.admin,
						bots: null,
						groups: null,
						unavailable: true
					}
				});
				continue;
			}
			const groups = [];
			const visibleKeys = /* @__PURE__ */ new Set();
			for (const group of channel.dsBot.groups.values()) {
				if (!visibleGroup(group, identity, scope)) continue;
				visibleKeys.add(group.key);
				const { members } = group;
				const visibleMembers = members?.map((member) => ({
					id: member.id,
					name: member.name,
					...member.role ? { role: member.role } : {},
					self: member.self,
					admin: member.admin
				})) ?? null;
				const visible = {
					target: group.target,
					channelId: group.channelId,
					targetType: "group",
					targetId: group.targetId,
					name: group.name,
					...group.unavailable ? { unavailable: true } : {},
					chatId: group.chatId,
					...group.roomId ? { roomId: group.roomId } : {},
					...group.adminId !== void 0 ? { adminId: group.adminId } : {},
					...group.adminName !== void 0 ? { adminName: group.adminName } : {},
					members: visibleMembers,
					...group.rosterComplete !== void 0 ? { rosterComplete: group.rosterComplete } : {}
				};
				groups.push(visible);
				targets.push(visible);
			}
			const bots = [];
			for (const bot of channel.dsBot.bots.values()) {
				if (!(identity.role === "orchestrator" || bot.self || [...bot.memberGroupKeys].some((key) => visibleKeys.has(key)))) continue;
				const copy = {
					target: bot.target,
					channelId: bot.channelId,
					targetType: "bot",
					targetId: bot.targetId,
					name: bot.name,
					...bot.unavailable ? { unavailable: true } : {},
					id: bot.id,
					...bot.role ? { role: bot.role } : {},
					self: bot.self,
					main: bot.main
				};
				bots.push(copy);
				targets.push(copy);
			}
			const adminNames = [...new Set(groups.flatMap((group) => group.adminName ? [group.adminName] : []))];
			const admin = identity.role === "orchestrator" ? channel.dsBot.admin : adminNames.length ? adminNames.join("、") : null;
			channels.push({
				id: channel.id,
				name: channel.name,
				enabled: true,
				dsBot: {
					self: channel.dsBot.self,
					admin,
					bots,
					groups
				}
			});
			continue;
		}
		if (channel.privateOnly) {
			channels.push({
				id: channel.id,
				name: channel.name,
				enabled: true,
				privateOnly: true
			});
			continue;
		}
		const groups = channel.groups ? [...channel.groups.values()].filter((group) => visibleGroup(group, identity, scope)).map((group) => ({
			target: group.target,
			channelId: group.channelId,
			targetType: "group",
			targetId: group.targetId,
			name: group.name,
			...group.unavailable ? { unavailable: true } : {},
			chatId: group.chatId
		})) : [];
		channels.push({
			id: channel.id,
			name: channel.name,
			enabled: true,
			groups
		});
		targets.push(...groups);
	}
	return {
		revision: currentRevision,
		channels,
		targets
	};
}
function groupLine(group) {
	return `- ${group.name} target: ${group.target}`;
}
function snapshotBody(catalog) {
	const enabled = catalog.channels.filter((channel) => channel.enabled).map((channel) => channel.name);
	const disabled = catalog.channels.filter((channel) => !channel.enabled).map((channel) => channel.name);
	const lines = [`Enabled channels: ${enabled.join(", ") || "(none)"}`, `Disabled channels: ${disabled.join(", ") || "(none)"}`];
	for (const channel of catalog.channels) {
		lines.push("", channel.name);
		if (!channel.enabled) {
			lines.push("  Status: disabled");
			continue;
		}
		if (channel.privateOnly) {
			lines.push("  Status: enabled");
			continue;
		}
		if (channel.dsBot) {
			const ds = channel.dsBot;
			lines.push(`  self: ${ds.self ?? "unavailable"}`);
			lines.push(`  Admin: ${ds.admin ?? "unavailable"}`);
			if (!ds.bots) lines.push("  Bots: unavailable");
			else if (!ds.bots.length) lines.push("  Bots: (none)");
			else {
				lines.push("  Bots:");
				for (const bot of ds.bots) lines.push(`    - ${botLabel(bot)} target: ${bot.target}`);
			}
			if (!ds.groups) lines.push("  Groups: unavailable");
			else if (!ds.groups.length) lines.push("  Groups: (none)");
			else {
				lines.push("  Groups:");
				for (const group of ds.groups) {
					lines.push(`    ${groupLine(group)}`);
					if (group.members) {
						const members = group.members.map((member) => `${member.name}${member.admin ? " (admin)" : ""}`).join(", ");
						lines.push(`      Members: ${members || "unavailable"}${group.rosterComplete === false ? " (partial)" : ""}`);
					} else lines.push("      Members: unavailable");
				}
			}
			continue;
		}
		if (!channel.groups) lines.push("  Groups: unavailable");
		else if (!channel.groups.length) lines.push("  Groups: (none)");
		else {
			lines.push("  Groups:");
			for (const group of channel.groups) lines.push(`    ${groupLine(group)}`);
		}
	}
	return lines.join("\n");
}
function scalarDiff(lines, label, before, after) {
	if (before === after) return;
	if (before === null) lines.push(`+ ${label}: ${after}`);
	else if (after === null) lines.push(`- ${label}: ${before}`);
	else lines.push(`~ ${label}: ${before} → ${after}`);
}
function diffDsBot(lines, before, after) {
	if (!after) return;
	const old = before ?? {
		self: null,
		admin: null,
		bots: [],
		groups: []
	};
	scalarDiff(lines, "DS Bot / self", old.self, after.self);
	scalarDiff(lines, "DS Bot / Admin", old.admin, after.admin);
	const oldBots = new Map((old.bots ?? []).map((bot) => [bot.id, bot]));
	const newBots = new Map((after.bots ?? []).map((bot) => [bot.id, bot]));
	for (const bot of oldBots.values()) if (!newBots.has(bot.id)) lines.push(`- DS Bot / Bots: ${bot.name}（已不存在，target ${bot.target} 失效）`);
	for (const bot of newBots.values()) {
		const prior = oldBots.get(bot.id);
		if (!prior) lines.push(`+ DS Bot / Bots: ${describeBot(bot)}`);
		else if (botLabel(prior) !== botLabel(bot) || prior.target !== bot.target) lines.push(`~ DS Bot / Bots: ${describeBot(prior)} → ${describeBot(bot)}`);
	}
	const oldGroups = new Map((old.groups ?? []).map((group) => [`${group.channelId}:${group.chatId}`, group]));
	const newGroups = new Map((after.groups ?? []).map((group) => [`${group.channelId}:${group.chatId}`, group]));
	for (const group of oldGroups.values()) if (!newGroups.has(`${group.channelId}:${group.chatId}`)) {
		lines.push(`- DS Bot / Group "${group.name}" target: ${group.target}（已删除，target 失效）`);
		for (const member of group.members ?? []) lines.push(`- DS Bot / Group "${group.name}" / Members: -${member.name}（群已删除）`);
	}
	for (const group of newGroups.values()) {
		const key = `${group.channelId}:${group.chatId}`;
		const prior = oldGroups.get(key);
		if (!prior) {
			lines.push(`+ DS Bot / Group "${group.name}" target: ${group.target}`);
			for (const member of group.members ?? []) lines.push(`+ DS Bot / Group "${group.name}" / Members: +${member.name}`);
			continue;
		}
		if (prior.name !== group.name || prior.target !== group.target) lines.push(`~ DS Bot / Group: "${prior.name}" → "${group.name}" target: ${group.target}`);
		if ((prior.adminName ?? null) !== (group.adminName ?? null)) lines.push(`~ DS Bot / Group "${group.name}" / Admin: ${prior.adminName ?? "unavailable"} → ${group.adminName ?? "unavailable"}`);
		const oldMembers = new Map((prior.members ?? []).map((member) => [member.id, member]));
		const newMembers = new Map((group.members ?? []).map((member) => [member.id, member]));
		for (const member of oldMembers.values()) if (!newMembers.has(member.id)) {
			const botDeleted = !oldBots.has(member.id) || !newBots.has(member.id);
			lines.push(`- DS Bot / Group "${group.name}" / Members: -${member.name}（${botDeleted ? "Bot 已删除" : "已离开群"}）`);
		}
		for (const member of newMembers.values()) {
			const priorMember = oldMembers.get(member.id);
			if (!priorMember) lines.push(`+ DS Bot / Group "${group.name}" / Members: +${member.name}`);
			else if (priorMember.name !== member.name || priorMember.role !== member.role || priorMember.admin !== member.admin) lines.push(`~ DS Bot / Group "${group.name}" / Members: ${priorMember.name}${priorMember.admin ? " (admin)" : ""} → ${member.name}${member.admin ? " (admin)" : ""}`);
		}
	}
}
function diffGroups(lines, channelName, before, after) {
	const oldGroups = new Map((before ?? []).map((group) => [group.chatId, group]));
	const newGroups = new Map((after ?? []).map((group) => [group.chatId, group]));
	for (const group of oldGroups.values()) if (!newGroups.has(group.chatId)) lines.push(`- ${channelName} / Group "${group.name}" target: ${group.target}（已删除，target 失效）`);
	for (const group of newGroups.values()) {
		const prior = oldGroups.get(group.chatId);
		if (!prior) lines.push(`+ ${channelName} / Group "${group.name}" target: ${group.target}`);
		else if (prior.name !== group.name || prior.target !== group.target) lines.push(`~ ${channelName} / Group: "${prior.name}" → "${group.name}" target: ${group.target}`);
	}
}
function diffBody(before, after) {
	const lines = [];
	const oldChannels = new Map(before.channels.map((channel) => [channel.id, channel]));
	for (const channel of after.channels) {
		const prior = oldChannels.get(channel.id);
		if (!prior) {
			lines.push(`+ ${channel.name}`);
			continue;
		}
		if (prior.enabled !== channel.enabled) lines.push(`~ ${channel.name} / Status: ${prior.enabled ? "enabled" : "disabled"} → ${channel.enabled ? "enabled" : "disabled"}`);
		if (!channel.enabled) continue;
		if (channel.dsBot) diffDsBot(lines, prior.dsBot, channel.dsBot);
		else if (!channel.privateOnly && !channel.dsBot) diffGroups(lines, channel.name, prior.groups ?? void 0, channel.groups ?? void 0);
	}
	return lines;
}
function injectContext(agent, identity, revisionValue, mode, text) {
	if (identity.role === "worker") {
		const binding = workerContexts.get(agent.session.id);
		if (binding) {
			binding.text = text;
			return;
		}
	}
	agent.inject(createUserMessage({
		content: [{
			type: "text",
			text
		}],
		source: {
			kind: "supermesh-chat-environment",
			mode,
			revision: revisionValue
		}
	}));
}
async function syncLoaded(agent, identity, full, currentRevision, forceFull = false) {
	const key = identityKey(identity);
	const next = await visibleEnvironment(full, identity, currentRevision);
	const signature = JSON.stringify({
		channels: next.channels,
		targets: next.targets
	});
	const id = agent.session.id;
	const state = sessionStates.get(id);
	if (forceFull || !state || state.identityKey !== key || currentRevision < state.revision) {
		injectContext(agent, identity, currentRevision, "snapshot", `[上下文注入 rev=${currentRevision}]\n${snapshotBody(next)}`);
		sessionStates.set(id, {
			identityKey: key,
			revision: currentRevision,
			signature,
			catalog: next
		});
		return;
	}
	if (state.signature === signature) {
		state.revision = currentRevision;
		state.catalog = next;
		return;
	}
	if (state.revision === currentRevision) {
		bumpRevision();
		currentRevision = revision;
		return syncLoaded(agent, identity, full, currentRevision, false);
	}
	if (state.revision === currentRevision - 1) {
		const lines = diffBody(state.catalog, next);
		if (lines.length) injectContext(agent, identity, currentRevision, "diff", `[上下文变更 rev=${currentRevision}]\n${lines.join("\n")}`);
		sessionStates.set(id, {
			identityKey: key,
			revision: currentRevision,
			signature,
			catalog: next
		});
		return;
	}
	injectContext(agent, identity, currentRevision, "snapshot", `[上下文注入 rev=${currentRevision}]\n${snapshotBody(next)}`);
	sessionStates.set(id, {
		identityKey: key,
		revision: currentRevision,
		signature,
		catalog: next
	});
}
function allFullTargets(full) {
	const handles = [];
	for (const channel of full.channels) {
		if (channel.dsBot?.bots) handles.push(...[...channel.dsBot.bots.values()].map((bot) => bot.target));
		const groups = channel.dsBot?.groups ?? channel.groups;
		if (groups) handles.push(...[...groups.values()].map((group) => group.target));
	}
	return handles;
}
async function resolveTarget(identity, handle) {
	const full = await refreshFull();
	const target = (await visibleEnvironment(full, identity, revision)).targets.find((item) => item.target === handle);
	if (target) return {
		status: "ok",
		target
	};
	return { status: allFullTargets(full).includes(handle) ? "denied" : "gone" };
}
const chatEnvironment = defineService({
	async snapshot(identity) {
		return visibleEnvironment(await refreshFull(), identity, revision);
	},
	async syncAgent(agent, identity, options = {}) {
		await syncLoaded(agent, identity, await refreshFull(), revision, options.forceFull);
	},
	async attach(agent, identity) {
		if (identity.role === "worker" && agent.ctx) {
			const binding = { text: "" };
			workerContexts.set(agent.session.id, binding);
			agent.ctx.effect(() => {
				const dispose = agent.ctx.systemPrompt.context({
					name: "supermesh:chat-environment",
					order: 9e3,
					required: true,
					interpolate: false,
					text: () => binding.text
				});
				return () => {
					dispose();
					if (workerContexts.get(agent.session.id) === binding) workerContexts.delete(agent.session.id);
				};
			}, "supermesh:chat-environment");
		}
		await syncLoaded(agent, identity, await refreshFull(), revision, true);
	},
	async reconcile(agents) {
		const full = await refreshFull();
		for (const { agent, identity } of agents) await syncLoaded(agent, identity, full, revision);
	},
	async targetGone(agent, identity) {
		await syncLoaded(agent, identity, await refreshFull(), revision, true);
	},
	resolveTarget,
	async visibleTargets(identity) {
		return (await visibleEnvironment(await refreshFull(), identity, revision)).targets;
	},
	async readTarget(identity, handle) {
		const resolved = await resolveTarget(identity, handle);
		return resolved.status === "ok" ? {
			...resolved,
			currentRevision: revision
		} : resolved;
	}
});
// src/utils/short-ids.ts
const kinds = [
	"th",
	"tr",
	"r",
	"m",
	"p",
	"s",
	"sv",
	"i"
];
const minLength = 8;
function shortKind(value) {
	return kinds.find((kind) => value.startsWith(`${kind}:`));
}
var ShortIds = class {
	history;
	canRead;
	buckets = /* @__PURE__ */ new Map();
	tokens = /* @__PURE__ */ new Map();
	constructor(history, canRead) {
		this.history = history;
		this.canRead = canRead;
	}
	bucket(kind, hash) {
		const key = `${kind}:${hash.slice(0, minLength)}`;
		return this.buckets.get(key) ?? this.history?.buckets.get(key);
	}
	register(kind, id, visible) {
		const hash = createHash("sha256").update(id).digest("hex");
		const key = `${kind}:${hash.slice(0, minLength)}`;
		let bucket = this.bucket(kind, hash);
		if (bucket && this.history && !this.buckets.has(key)) {
			if (bucket.some((row) => row.id === id)) return {
				hash,
				bucket
			};
			bucket = [...bucket];
			this.buckets.set(key, bucket);
		}
		if (!bucket) {
			bucket = [];
			this.buckets.set(key, bucket);
		}
		const existing = bucket.find((candidate) => candidate.id === id);
		if (!existing) bucket.push({
			hash,
			id,
			visible: visible ?? true
		});
		else if (visible) existing.visible = true;
		if ((existing?.visible ?? visible ?? true) && id.length > 10) this.tokens.set(id, kind);
		return {
			hash,
			bucket
		};
	}
	add(kind, id, visible = true) {
		this.register(kind, id, visible);
	}
	short(kind, id) {
		const { hash, bucket } = this.register(kind, id);
		let length = minLength;
		while (bucket.some((other) => other.id !== id && other.hash.startsWith(hash.slice(0, length)))) if (++length > hash.length) throw new Error("ID 哈希冲突，请使用完整 ID");
		return `${kind}:${hash.slice(0, length)}`;
	}
	resolve(kind, value) {
		const ref = value.trim();
		const type = shortKind(ref);
		if (!type && /^[a-z]{1,3}:[\da-f]+$/i.test(ref)) {
			const hash = createHash("sha256").update(ref).digest("hex");
			if (!this.bucket(kind, hash)?.some((row) => row.id === ref && row.visible && this.canRead?.(kind, row.id) !== false)) throw new Error("未知短 ID 类型");
		}
		if (!type) return value;
		if (type !== kind) throw new Error(`短 ID 类型不符，需要 ${kind}:`);
		const prefix = ref.slice(kind.length + 1).toLowerCase();
		if (!/^[a-f0-9]{8,64}$/.test(prefix)) throw new Error("短 ID 格式错误，需 8–64 位十六进制");
		const matches = this.bucket(kind, prefix)?.filter((candidate) => candidate.hash.startsWith(prefix));
		if (!matches?.some((candidate) => candidate.visible && this.canRead?.(kind, candidate.id) !== false)) throw new Error("短 ID 不存在或无权访问");
		if (matches.length !== 1) throw new Error("短 ID 有歧义，请重新读取或使用完整 ID");
		return matches[0].id;
	}
	text(text) {
		return text.replace(/(thread\/|trigger\/)?([\w:./!-]{11,})/g, (token, path, value) => {
			const id = this.tokens.has(value) || this.history?.tokens.has(value) ? value : value.replace(/[.:!]+$/, "");
			const kind = this.tokens.get(id) ?? this.history?.tokens.get(id);
			return kind && this.canRead?.(kind, id) !== false ? `${path ?? ""}${this.short(kind, id)}${value.slice(id.length)}` : token;
		});
	}
};
// src/service/references.ts
const history = new ShortIds();
const sources = {
	tr: /* @__PURE__ */ new Map(),
	m: /* @__PURE__ */ new Map()
};
let triggerCursor = 0;
let mailCursor = 0;
const references = defineService({
	scope(identity) {
		if (identity.role === "orchestrator") return { type: "orchestrator" };
		if (identity.role === "manager" && identity.projectId) return {
			type: "manager",
			projectId: identity.projectId
		};
		if (identity.role === "supervisor" && identity.supervisorId) return {
			type: "supervisor",
			supervisorId: identity.supervisorId
		};
		return null;
	},
	async load(identity) {
		const { threads, triggers, projects, workers, supervisors, assignments, mail, pending } = await db.reference.listCandidates(triggerCursor, mailCursor);
		const linked = identity?.role === "worker" && identity.ticketId ? new Set((await db.ticketThread.listByTicket(identity.ticketId)).map((link) => link.threadId)) : /* @__PURE__ */ new Set();
		const hidden = /* @__PURE__ */ new Set();
		const chats = /* @__PURE__ */ new Set();
		const scope = identity && references.scope(identity);
		const owned = new Set(pending.filter((row) => scope && db.inbox.owns({
			...row,
			type: roles$2[row.type]
		}, scope)).map((row) => row.id));
		const refs = new ShortIds(history, (kind, id) => {
			if (kind === "i") return !identity || owned.has(id);
			if (kind === "tr" || kind === "m") return !hidden.has(sources[kind].get(id) ?? "");
			return true;
		});
		for (const thread of threads) {
			if (thread.kind === "chat" && isChatChannelId(thread.channelId)) {
				chats.add(thread.id);
				const { scope, chatId } = extractChatScopeAndId(thread.channelId, thread.refId);
				if (identity?.role === "worker" && scope === "direct" && !linked.has(thread.id)) hidden.add(thread.id);
				refs.add("r", chatId, !hidden.has(thread.id));
			}
			refs.add("th", thread.id, !hidden.has(thread.id));
		}
		for (const trigger of triggers) {
			history.add("tr", trigger.id);
			sources.tr.set(trigger.id, trigger.threadId);
			if (trigger.ref && trigger.ref !== "passive_batch" && chats.has(trigger.threadId)) {
				history.add("m", trigger.ref);
				sources.m.set(trigger.ref, trigger.threadId);
			}
			triggerCursor = Math.max(triggerCursor, trigger.cursor);
		}
		const global = !identity || identity.role === "orchestrator";
		for (const project of projects) {
			const own = global || project.id === identity?.projectId;
			refs.add("p", project.id, own || identity?.role === "supervisor");
			if (project.orchestratorSessionId) refs.add("s", project.orchestratorSessionId, own);
		}
		for (const worker of workers) refs.add("s", worker.id, !identity || worker.id === identity.workerId || identity.role === "manager" && worker.projectId === identity.projectId);
		const related = new Set(assignments.filter((link) => link.projectId === identity?.projectId).map((link) => link.supervisorId));
		for (const supervisor of supervisors) {
			const visible = global || supervisor.id === identity?.supervisorId || identity?.role === "manager" && related.has(supervisor.id);
			refs.add("sv", supervisor.id, visible);
			if (supervisor.sessionId) refs.add("s", supervisor.sessionId, visible);
		}
		for (const row of mail) {
			history.add("i", row.id);
			mailCursor = Math.max(mailCursor, row.cursor);
		}
		return refs;
	}
});
// src/service/inbox.ts
const MAX_TRACKED_EXPLICIT_TRIGGERS = 256;
const MAX_HIGHLIGHTED_PASSIVE_PROPOSALS = 3;
const remindedExplicitChatTriggers = /* @__PURE__ */ new Set();
let stopped$3 = false;
function chatNotices(items, refs, seen) {
	const lines = [];
	for (const [threadId, group] of Map.groupBy(items, (item) => item.threadId)) {
		const title = sanitizeChatTitle(group[0].thread?.title ?? "", threadId?.startsWith("ds-bot:") ? "DS Bot" : "");
		const ids = new Set(group.map((item) => refs.short("tr", item.triggerId)));
		const first = threadId && !seen.has(threadId);
		if (first) {
			seen.add(threadId);
			if (!threadId.startsWith("ds-bot:")) ids.add(refs.short("th", threadId));
		}
		const label = first && title && !isOpaqueIdentifier(title) ? `[${refs.text(title)}] ` : "";
		lines.push(`- ${label}${[...ids].join(" ")}`);
	}
	return lines;
}
function rememberBounded(set, id) {
	if (!id || set.has(id)) return;
	while (set.size >= MAX_TRACKED_EXPLICIT_TRIGGERS) {
		const oldest = set.values().next().value;
		if (oldest === void 0) break;
		set.delete(oldest);
	}
	set.add(id);
}
const inbox = defineService({
	notify: singlet((agent) => `inbox:notify:${agent.session.id}`, async (agent) => {
		if (agent.status !== "idle") return;
		const identity = await session.resolve(agent.session.id);
		if (identity) await chatEnvironment.syncAgent(agent, identity);
		if (!(await setting.load()).inboxPush) return;
		const mailbox = await inbox.peek(agent.session.id);
		if (!mailbox) return;
		const revision = mailbox.messages.map((message) => [message.id, message.escalations]).sort().map((parts) => parts.join(":")).join("|");
		if (!revision) return;
		const { events } = await session.history(agent.session.id);
		const queuedMessages = [...agent.inbox.nextTurn, ...agent.inbox.nextStep];
		const pendingChat = mailbox.role === "orchestrator" ? mailbox.messages.filter((msg) => msg.status === "pending" && msg.kind === "trigger" && msg.thread?.kind === "chat" && msg.triggerId) : [];
		const hasNoticeRevision = (targetRevision) => {
			if (queuedMessages.some((message) => message.source.kind === "supermesh-mailbox" && message.source.revision === targetRevision)) return true;
			return events.some((event) => (event.type === "user/message" ? [event.data] : event.type === "agent/inbox/spliced" ? event.data.inserted : []).some((message) => message.source.kind === "supermesh-mailbox" && message.source.revision === targetRevision));
		};
		if (hasNoticeRevision(revision)) {
			if (mailbox.role !== "orchestrator" || queuedMessages.some((message) => message.source.kind === "supermesh-mailbox")) return;
			const candidates = pendingChat.filter((msg) => msg.trigger?.mentioned && !remindedExplicitChatTriggers.has(msg.triggerId));
			if (candidates.length === 0) return;
			const recentRows = await db.inbox.listRecent(200);
			const unanswered = candidates.filter((msg) => {
				const answered = recentRows.some((row) => row.type === "user" && (row.kind === "notice" || row.kind === "ask") && (row.triggerId === msg.triggerId || msg.threadId !== null && row.threadId === msg.threadId && row.createdAt >= msg.createdAt));
				if (answered) rememberBounded(remindedExplicitChatTriggers, msg.triggerId);
				return !answered;
			});
			if (unanswered.length === 0) return;
			const reminderRevision = `unanswered:${unanswered.map((item) => item.triggerId).sort().join("|")}`;
			const refs = await references.load();
			for (const item of unanswered) rememberBounded(remindedExplicitChatTriggers, item.triggerId);
			if (hasNoticeRevision(reminderRevision)) return;
			const summary = boundContextSummary(`提醒：${unanswered.length} 条点名/私聊消息尚未回复，请优先响应并完成邮件。`);
			const lines = [
				"提醒：以下明确点名/私聊消息仍处于待处理状态且尚未回复、回答或提问（send_channel / ask_user）：",
				...chatNotices(unanswered, refs, /* @__PURE__ */ new Set()),
				"请优先回复或询问对应会话，处理完成后调用 inbox_kill 收尾。"
			];
			const reminderMessage = createUserMessage({
				content: [{
					type: "text",
					text: lines.join("\n")
				}],
				source: {
					kind: "supermesh-mailbox",
					form: "notice",
					summary,
					revision: reminderRevision
				}
			});
			if (stopped$3 || !await session.resolve(agent.session.id)) return;
			agent.followup(reminderMessage);
			return;
		}
		const headline = `你有${mailbox.pendingCount}个未处理邮件。用 read_mailbox 读取邮件和项目上下文，处理完成后显式完成邮件。`;
		const textParts = [headline];
		if (pendingChat.length) {
			const refs = await references.load();
			const seen = /* @__PURE__ */ new Set();
			const explicitChat = pendingChat.filter((msg) => msg.trigger?.mentioned);
			const passiveChat = pendingChat.filter((msg) => !msg.trigger?.mentioned);
			if (explicitChat.length > 0) textParts.push(`优先待回点名/私聊（共 ${explicitChat.length} 条）：`, ...chatNotices(explicitChat, refs, seen));
			if (passiveChat.length > 0) {
				const highlighted = passiveChat.slice(0, MAX_HIGHLIGHTED_PASSIVE_PROPOSALS);
				const overflowHint = passiveChat.length > highlighted.length ? `，仅列出前 ${highlighted.length} 条` : "";
				textParts.push(`待审群聊旁听提案（共 ${passiveChat.length} 条${overflowHint}）：`, ...chatNotices(highlighted, refs, seen));
			}
		}
		const text = textParts.join("\n");
		const message = createUserMessage({
			content: [{
				type: "text",
				text
			}],
			source: {
				kind: "supermesh-mailbox",
				form: "notice",
				summary: boundContextSummary(headline),
				revision
			}
		});
		if (stopped$3 || !await session.resolve(agent.session.id)) return;
		agent.followup(message);
	}),
	async peek(id, ids) {
		const identity = await session.resolve(id);
		if (!identity) return null;
		const scope = references.scope(identity);
		if (!scope) return null;
		const pending = await db.inbox.listScoped(scope);
		const rows = ids?.length ? pending.filter((row) => ids.includes(row.id)) : pending;
		const triggers = /* @__PURE__ */ new Map();
		const passiveTriggerIds = /* @__PURE__ */ new Set();
		for (const triggerId of new Set(rows.map((message) => message.triggerId).filter(Boolean))) {
			const trigger = await db.trigger.findById(triggerId);
			if (trigger) {
				const authority = await resolveChatTriggerAuthority(trigger);
				const meta = await db.sourceState.find(trigger.channelId, `trigger_meta:${trigger.id}`);
				let round;
				if (meta) try {
					const parsed = JSON.parse(meta.value);
					if (parsed && typeof parsed === "object" && !Array.isArray(parsed) && "round" in parsed) round = parsed.round;
				} catch {}
				const [dispositions, route] = await Promise.all([db.triggerDisposition.listByTrigger(trigger.id), db.triggerRoute.find(trigger.id)]);
				triggers.set(triggerId, {
					kind: trigger.kind,
					actorName: trigger.actorName,
					human: Boolean(trigger.human),
					mentioned: Boolean(trigger.mentioned),
					strength: await triggerStrength(trigger),
					...round ? { round } : {},
					...authority ? {
						senderRole: authority.role,
						canDispatch: authority.canDispatch,
						scope: authority.scope
					} : {},
					...dispositions.length ? { dispositions } : {},
					...route ? { route: {
						requeued: route.requeued,
						requeuedAt: route.requeuedAt,
						fanout: route.fanouts,
						handbacks: route.handbacks
					} } : {}
				});
				if (trigger.ref === "passive_batch") passiveTriggerIds.add(triggerId);
			}
		}
		const threads = /* @__PURE__ */ new Map();
		const threadInfo = async (thread) => {
			const projectId = isMeshGroup(thread.id) ? null : thread.projectId;
			const owner = projectId ? await db.project.findById(projectId) : void 0;
			return {
				id: thread.id,
				channelId: thread.channelId,
				kind: thread.kind,
				refId: thread.refId,
				title: thread.title,
				url: thread.url,
				triage: thread.triage,
				projectId,
				repository: thread.channelId === "github" || thread.channelId === "gitlab" ? repositoryOf(thread.url) : null,
				project: owner ? {
					id: owner.id,
					name: owner.name,
					enabled: Boolean(owner.enabled)
				} : null
			};
		};
		for (const threadId of new Set(rows.map((message) => message.threadId).filter(Boolean))) {
			const thread = await db.thread.findById(threadId);
			if (!thread) continue;
			threads.set(thread.id, await threadInfo(thread));
		}
		const triggerContexts = /* @__PURE__ */ new Map();
		for (const link of await db.triggerThread.listContextThreadsFor([...new Set(rows.map((message) => message.triggerId).filter(Boolean))])) {
			const list = triggerContexts.get(link.triggerId) ?? [];
			list.push({
				relation: link.relation,
				via: "trigger",
				thread: await threadInfo(link.thread)
			});
			triggerContexts.set(link.triggerId, list);
		}
		const ticketContexts = /* @__PURE__ */ new Map();
		for (const link of await db.ticketContextThread.listEntriesFor([...new Set(rows.map((message) => message.ticketId).filter(Boolean))])) {
			const list = ticketContexts.get(link.ticketId) ?? [];
			list.push({
				relation: "context",
				via: "ticket",
				thread: await threadInfo(link.thread)
			});
			ticketContexts.set(link.ticketId, list);
		}
		const authorizationByTicket = /* @__PURE__ */ new Map();
		for (const ticketId of new Set(rows.map((message) => message.ticketId).filter((id) => Boolean(id)))) {
			const summary = summarizeAuthorization(await db.ticketAuthorization.listByTicket(ticketId));
			if (!summary.current) continue;
			authorizationByTicket.set(ticketId, {
				state: summary.state,
				basis: summary.current.basis,
				reason: summary.reason,
				...summary.latestRecheck?.recheckedAt ? { recheckedAt: summary.latestRecheck.recheckedAt } : {},
				policyDigest: summary.latestRecheck?.policyDigest ?? summary.current.policyDigest
			});
		}
		const enriched = await Promise.all(rows.map(async (message) => {
			const followup = message.triggerId ? await triggerRouting.followup(message, scope.type) : void 0;
			const seen = /* @__PURE__ */ new Set();
			const contexts = [];
			for (const item of [...message.triggerId ? triggerContexts.get(message.triggerId) ?? [] : [], ...message.ticketId ? ticketContexts.get(message.ticketId) ?? [] : []]) {
				if (seen.has(item.thread.id)) continue;
				seen.add(item.thread.id);
				contexts.push(item);
			}
			return {
				...message,
				...message.ticketId && authorizationByTicket.has(message.ticketId) ? { authorization: authorizationByTicket.get(message.ticketId) } : {},
				...message.triggerId && triggers.has(message.triggerId) ? { trigger: triggers.get(message.triggerId) } : {},
				...message.threadId && threads.has(message.threadId) ? { thread: threads.get(message.threadId) } : {},
				...contexts.length ? { contexts } : {},
				...scope.type === "orchestrator" && message.kind === "trigger" && isMeshGroup(message.threadId) ? { projectId: null } : {},
				...followup ? { followup } : {}
			};
		}));
		const messages = scope.type === "orchestrator" ? [...enriched].sort((a, b) => orchestratorMessagePriority(a, passiveTriggerIds) - orchestratorMessagePriority(b, passiveTriggerIds) || a.createdAt.localeCompare(b.createdAt) || a.seq - b.seq) : enriched;
		const projects = scope.type === "orchestrator" && rows.some((row) => isMeshGroup(row.threadId)) ? [] : (await db.project.listAll()).filter((project) => project.enabled && (identity.role === "orchestrator" || project.id === identity.projectId)).map(({ id, name, directory, remoteUrl }) => ({
			id,
			name,
			directory,
			remoteUrl,
			repository: repositoryOf(remoteUrl)
		}));
		return {
			sessionId: id,
			role: scope.type,
			projects,
			pendingCount: pending.length,
			messages
		};
	},
	async read(id, ids) {
		const mailbox = await inbox.peek(id, ids);
		if (!mailbox) throw new Error("unknown_session");
		const now = (/* @__PURE__ */ new Date()).toISOString();
		await db.inbox.markRead(mailbox.messages.filter((message) => !message.readAt).map((message) => message.id), now);
		if (!ids?.length) return mailbox;
		const missing = ids.filter((id) => !mailbox.messages.some((message) => message.id === id));
		return {
			...mailbox,
			missing
		};
	},
	async complete(id, ids) {
		const identity = await session.resolve(id);
		if (!identity) throw new Error("unknown_session");
		const scope = references.scope(identity);
		if (!scope) throw new Error("unknown_session");
		if (identity.role === "manager" && identity.projectId) for (const messageId of new Set(ids)) {
			const row = await db.inbox.findById(messageId);
			if (row?.triggerId && row.ticketId && row.kind === "trigger" && row.type === "manager") await triggerRouting.claim(row.ticketId, row.triggerId);
		}
		return db.inbox.completeScoped(ids, scope, (/* @__PURE__ */ new Date()).toISOString());
	},
	start() {
		if (singlet.busy("inbox:delivery") || singlet.busy("inbox:answers")) throw new Error("inbox_busy");
		stopped$3 = false;
		return async () => {
			stopped$3 = true;
			await Promise.allSettled([singlet.drain()]);
		};
	},
	deliver: singlet("inbox:delivery", async () => {
		const settings = await setting.load();
		const notified = /* @__PURE__ */ new Set();
		const woken = /* @__PURE__ */ new Set();
		for (const message of await db.inbox.listDelivery()) {
			if (stopped$3) break;
			const key = [
				message.type,
				message.projectId,
				message.supervisorId,
				message.ticketId
			].join(":");
			if (message.ticketId && (await db.ticket.findById(message.ticketId))?.paused) continue;
			if (message.type === "manager" && message.projectId && !(await db.project.findById(message.projectId))?.enabled) continue;
			if (message.type === "supervisor" && message.supervisorId && (await db.supervisor.findById(message.supervisorId))?.status !== "active") continue;
			if (message.kind === "notice" && message.ticketId && message.triggerId && await triggerRouting.isContextOnly(message.triggerId, message.ticketId)) continue;
			if (notified.has(key)) continue;
			if (message.deliveryState === "failed" && message.nextRetryAt === null || message.nextRetryAt && message.nextRetryAt > (/* @__PURE__ */ new Date()).toISOString()) continue;
			try {
				const id = await recipient(message);
				if (!id) throw new Error("recipient_session_unavailable");
				const agent = await session.activate(id);
				if (stopped$3) break;
				if (agent.status === "idle" && !woken.has(id)) {
					woken.add(id);
					await inbox.notify(agent);
				}
				notified.add(key);
				if (message.deliveryState !== "sent" || !message.deliveredAt) await db.inbox.resetDelivery(message.id);
			} catch (error) {
				if (stopped$3) break;
				const reason = error instanceof Error ? error.message : String(error);
				const attempts = message.deliveryAttempts + 1;
				const delay = Math.min(2 ** Math.min(attempts, 20), settings.deliveryRetryCeilingSeconds) * 1e3;
				await db.inbox.recordDeliveryFailure(message.id, reason, new Date(Date.now() + delay).toISOString());
				if (attempts >= settings.deliveryMaxAttempts) await db.inbox.markStalled(message.id, reason);
			}
		}
	}),
	deliverAnswers: singlet("inbox:answers", async () => {
		for (const message of await db.inbox.listAnswered()) {
			if (stopped$3) break;
			if (!message.answer || message.nextRetryAt && message.nextRetryAt > (/* @__PURE__ */ new Date()).toISOString()) continue;
			try {
				if (message.origin !== "worker") {
					await db.inbox.enqueueAnswer(message);
					await db.inbox.settleAnswer(message.id, (/* @__PURE__ */ new Date()).toISOString());
					continue;
				}
				if (message.ticketId && (await db.ticket.findById(message.ticketId))?.paused) continue;
				const worker = message.workerId ? await db.worker.findById(message.workerId) : void 0;
				if (!worker) {
					await db.inbox.relayAnswer(message.id, "提问的 Worker 记录已不存在，答案没能送到它手里", (/* @__PURE__ */ new Date()).toISOString());
					continue;
				}
				if (worker.status === "queued") continue;
				const ticket = message.ticketId ? await db.ticket.findById(message.ticketId) : void 0;
				if (ticket && ![
					"done",
					"completed",
					"cancelled"
				].includes(ticket.status)) {
					const decision = await authorization.recheck(ticket.id, { dedupe: true });
					if (!decision.allowed) {
						await authorization.notifyDenied(ticket.id, decision);
						await db.inbox.relayAnswer(message.id, `授权复核未通过（${authorizationReasonLabel(decision.reason)}），答案未送达 Worker`, (/* @__PURE__ */ new Date()).toISOString());
						continue;
					}
				}
				if (!await session.resolve(worker.id)) {
					await db.inbox.relayAnswer(message.id, `${worker.id} 的会话已归档或日志缺失，答案没能送到它手里`, (/* @__PURE__ */ new Date()).toISOString());
					continue;
				}
				const refs = await references.load();
				if (!await resumeWorker(worker, message.answeredBy === "user")) continue;
				await session.activate(worker.id);
				await session.send(worker.id, `[Answer ${refs.short("i", message.id)}] ${refs.text(message.answer)}`, "reply", `supermesh:answer:${message.id}`);
				await db.inbox.finishAnswer(message.id, (/* @__PURE__ */ new Date()).toISOString());
			} catch (error) {
				if (stopped$3) break;
				const reason = error instanceof Error ? error.message : String(error);
				const settings = await setting.load();
				const attempts = message.deliveryAttempts + 1;
				const delays = Math.min(2 ** Math.min(attempts, 20), settings.deliveryRetryCeilingSeconds) * 1e3;
				await db.inbox.recordDeliveryFailure(message.id, reason, new Date(Date.now() + delays).toISOString());
				if (attempts >= settings.deliveryMaxAttempts) await db.inbox.relayAnswer(message.id, `答案投递失败（${reason}）`, (/* @__PURE__ */ new Date()).toISOString());
			}
		}
	})
});
/**
* 把已经结束、但会话还在的 Worker 重新拉起来。
*
* 答案要送进一个 ended 的 Worker，光 send 不够：worker 记录不回到 running，
* 这一轮结束时就没人收尾（observe 只认 running），票会一直停在原状态。
*/
async function resumeWorker(worker$2, human) {
	if (worker$2.status !== "ended") return true;
	return worker.resume(worker$2.id, (/* @__PURE__ */ new Date()).toISOString(), human ? { priority: "human" } : {});
}
function isMeshGroup(threadId) {
	return threadId?.startsWith("ds-bot:group:") ?? false;
}
async function recipient(message) {
	if (message.type === "orchestrator") return session.create("orchestrator", {});
	if (message.type === "manager" && message.projectId) return session.create("manager", { projectId: message.projectId });
	if (message.type === "supervisor" && message.supervisorId) return session.create("supervisor", { supervisorId: message.supervisorId });
	throw new Error("invalid_inbox_recipient");
}
function orchestratorMessagePriority(message, passiveTriggerIds) {
	if (!Boolean(message.triggerId && passiveTriggerIds.has(message.triggerId))) {
		if (message.id.startsWith("supermesh:answer:") || message.kind === "ask" || message.kind === "trigger" && (message.trigger?.strength === "explicit" || message.trigger?.mentioned === true)) return 0;
		return 1;
	}
	return message.message.includes("· 紧急 ·") ? 2 : 3;
}
// src/service/session.ts
const presets = [
	"orchestrator",
	"manager",
	"supervisor"
];
const presetIds = new Set(presets);
const workerExcludedPresets = /* @__PURE__ */ new Set(["cordis"]);
const registered = /* @__PURE__ */ new Set();
const activeWorkers = /* @__PURE__ */ new Set();
const persistedMetaCache = /* @__PURE__ */ new Map();
const PERSISTED_META_TTL_MS = 15e3;
let controller$2 = new AbortController();
let stopped$2 = false;
function detached(ctx, sid, snapshot) {
	const log = checkSessionLog(sid, snapshot.session, snapshot.events, snapshot.inheritedEventCount, "snapshot");
	return Session.fromData(new ArraySessionData(log, ctx.sessionData), {
		mode: "restore",
		projections: ctx.sessions.messageProjections
	});
}
const session = defineService({
	register(id) {
		registered.add(id);
		return () => {
			registered.delete(id);
		};
	},
	isOwnPreset(id) {
		return registered.has(id) || presetIds.has(id);
	},
	isWorkerPresetAllowed(id) {
		return !session.isOwnPreset(id) && !workerExcludedPresets.has(id);
	},
	/** 同步判定一个 Agent 是不是插件的四个角色会话：Worker 靠活跃集合，其余按预设判断。 */
	roleOf(agent) {
		if (activeWorkers.has(agent.session.id)) return "worker";
		if (agent.session.header.parentSession && activeWorkers.has(agent.session.header.parentSession)) return "worker";
		const preset = getServerContext(server).agentPresets.composedPreset(agent.ctx);
		if (!preset || !registered.has(preset)) return null;
		return presets.find((role) => role === preset) ?? null;
	},
	async attach(agent) {
		const ctx = getServerContext(server);
		if (agent.session.header.origin === "subagent" || agent.session.header.parentSession || ctx.workspaceRegistry.archivedSessionIds.includes(agent.session.id)) return null;
		if (await db.worker.findById(agent.session.id)) {
			activeWorkers.add(agent.session.id);
			agent.ctx.effect(() => () => {
				activeWorkers.delete(agent.session.id);
			}, "supermesh:worker-role");
			return "worker";
		}
		const preset = ctx.agentPresets.composedPreset(agent.ctx);
		if (!preset || !registered.has(preset)) return null;
		const role = presets.find((role) => role === preset);
		if (!role) return null;
		if (role === "orchestrator") {
			const current = await session.findOrchestrator();
			if (current && current !== agent.session.id) throw new Error("ambiguous_orchestrator_session");
		}
		await bindWorkspace(agent.session.id, agent.session.header.cwd);
		if (role === "orchestrator") await orchestratorId(() => storage.setItem("orchestrator.id", agent.session.id));
		return role;
	},
	start() {
		if (singlet.busy("session:workspace")) throw new Error("session_busy");
		controller$2 = new AbortController();
		stopped$2 = false;
		persistedMetaCache.clear();
		return async () => {
			stopped$2 = true;
			persistedMetaCache.clear();
			controller$2.abort(/* @__PURE__ */ new Error("session_stopped"));
			await Promise.allSettled([singlet.drain()]);
		};
	},
	async resolve(id) {
		const ctx = getServerContext(server);
		const sid = SessionId(id);
		if (ctx.workspaceRegistry.archivedSessionIds.includes(sid)) return null;
		let header;
		let preset;
		const live = ctx.agents.get(sid);
		if (live) {
			header = live.session.header;
			preset = ctx.agentPresets.composedPreset(live.ctx) ?? ctx.agentPresets.presetForSession(live.session);
		} else {
			const cached = persistedMetaCache.get(id);
			if (cached && cached.expiresAt > Date.now()) {
				header = cached.header;
				preset = cached.preset;
			} else try {
				const snapshot = await ctx.sessionQuery.readSession(sid);
				header = snapshot.session;
				preset = snapshot.events.reduce(agentPresetProjectionDefinition.apply, agentPresetProjectionDefinition.init(header));
				persistedMetaCache.set(id, {
					header,
					preset,
					expiresAt: Date.now() + PERSISTED_META_TTL_MS
				});
			} catch (error) {
				if (error instanceof Error && "code" in error && error.code === "SESSION_QUERY_SESSION_NOT_FOUND") return null;
				throw error;
			}
		}
		if (header.origin === "subagent" || header.parentSession) return null;
		const [worker, project, supervisor] = await Promise.all([
			db.worker.findById(id),
			db.project.findBySession(id),
			db.supervisor.findBySession(id)
		]);
		if ([
			worker,
			project,
			supervisor
		].filter(Boolean).length > 1) throw new Error("session_binding_conflict");
		if (worker) {
			const ticket = await db.ticket.findById(worker.ticketId);
			return ticket ? {
				role: "worker",
				projectId: ticket.projectId,
				ticketId: ticket.id,
				workerId: worker.id
			} : null;
		}
		if (!preset || !registered.has(preset)) return null;
		if (project) return preset === "manager" ? {
			role: preset,
			projectId: project.id
		} : null;
		if (supervisor) return preset === "supervisor" && supervisor.status === "active" ? {
			role: preset,
			supervisorId: supervisor.id
		} : null;
		return preset === "orchestrator" && await orchestratorId(() => storage.getItem("orchestrator.id")) === id ? { role: preset } : null;
	},
	/**
	* 按会话日志重建一个 Session 实例。没有活动 Agent 的票（Worker 已结束）也要能读
	* 它自己的投影 —— 官方 forge-session 的绑定正是从这份日志折出来的。
	*/
	async instance(id) {
		const ctx = getServerContext(server);
		const sid = SessionId(id);
		if (ctx.workspaceRegistry.archivedSessionIds.includes(sid)) return null;
		try {
			return detached(ctx, sid, await ctx.sessionQuery.readSession(sid));
		} catch {
			return null;
		}
	},
	async findOrchestrator() {
		const id = await orchestratorId(() => storage.getItem("orchestrator.id"));
		return id && (await session.resolve(id))?.role === "orchestrator" ? id : null;
	},
	async workerWorkspace(project) {
		const workspace = getServerContext(server).workspaceRegistry.get(WorkspaceId(project.workspaceId));
		if (!workspace || await workspace.status() !== "ok") throw new Error("project_workspace_missing");
		if (workspace.path !== await realpathNormalize(project.directory)) throw new Error("project_workspace_mismatch");
		return workspace;
	},
	create: singlet((role, options) => `session:create:${role}:${role === "worker" ? options.sessionId : role === "manager" ? options.projectId : role === "supervisor" ? options.supervisorId : "orchestrator"}`, async (role, options) => {
		if (stopped$2) throw new Error("runtime_stopping");
		const ctx = getServerContext(server);
		const project = options.projectId ? await db.project.findById(options.projectId) : void 0;
		const supervisor = options.supervisorId ? await db.supervisor.findById(options.supervisorId) : void 0;
		if (role === "manager" && !project) throw new Error("project_not_found");
		if (role === "supervisor" && (!supervisor || supervisor.status !== "active")) throw new Error("supervisor_not_active");
		if (role === "orchestrator") {
			const existing = await session.findOrchestrator();
			if (existing) {
				await bindWorkspace(existing);
				await ctx.workspaceRegistry.pinSession(SessionId(existing)).catch(() => void 0);
				return existing;
			}
		}
		if (role === "manager" && project?.orchestratorSessionId) {
			const identity = await session.resolve(project.orchestratorSessionId);
			if (identity?.role === "manager" && identity.projectId === project.id) {
				await bindWorkspace(project.orchestratorSessionId);
				return project.orchestratorSessionId;
			}
			if (identity) throw new Error("session_binding_conflict");
		}
		if (role === "supervisor" && supervisor?.sessionId) {
			const identity = await session.resolve(supervisor.sessionId);
			if (identity?.role === "supervisor" && identity.supervisorId === supervisor.id) {
				await bindWorkspace(supervisor.sessionId);
				return supervisor.sessionId;
			}
			if (identity) throw new Error("session_binding_conflict");
		}
		const requestedId = options.sessionId ?? randomUUID();
		let workspaceId;
		if (role === "worker") {
			const worker = await db.worker.findById(requestedId);
			if (!worker || worker.ticketId !== options.ticketId || worker.status === "ended" || !project || (await db.ticket.findById(worker.ticketId))?.projectId !== project.id) throw new Error("worker_binding_required");
			workspaceId = (await session.workerWorkspace(project)).id;
		} else workspaceId = (await session.workspace()).id;
		const rawWorkerPreset = role === "worker" ? (await setting.load()).workerPreset : void 0;
		const workerPreset = rawWorkerPreset && session.isWorkerPresetAllowed(rawWorkerPreset) ? rawWorkerPreset : void 0;
		if (options.sessionId && ctx.workspaceRegistry.archivedSessionIds.includes(SessionId(requestedId))) throw new Error("session_identity_conflict");
		const id = (await ctx.sessionController.create({
			sessionId: SessionId(requestedId),
			workspaceId,
			...role === "worker" ? workerPreset ? { agentPreset: workerPreset } : {} : { agentPreset: role }
		})).sessionId;
		if (id !== requestedId) {
			await ctx.workspaceRegistry.archiveSession(id, { stopActivity: true }).catch(() => void 0);
			throw new Error("session_identity_conflict");
		}
		if (role === "orchestrator") await orchestratorId(() => storage.setItem("orchestrator.id", id));
		if (project && role === "manager") await db.project.setManager(project.id, id, (/* @__PURE__ */ new Date()).toISOString());
		if (supervisor && role === "supervisor") await db.supervisor.attachSession(supervisor.id, id);
		const title = role === "orchestrator" ? "[路由] 主编排" : role === "manager" ? `[路由] ${project.name}` : role === "supervisor" ? `[协调] ${supervisor.title}` : void 0;
		if (title) await ctx.sessionController.rename({
			sessionId: id,
			title
		});
		if (role === "orchestrator") await ctx.workspaceRegistry.pinSession(SessionId(id)).catch(() => void 0);
		if (role !== "worker") await inbox.notify(await resolveAgent(id));
		if (options.prompt) await session.send(id, (await references.load()).text(options.prompt));
		return id;
	}),
	send: singlet((id, text, _mode, requestId = "") => `session:send:${id}:${requestId}:${text.length}:${text.slice(0, 64)}`, async (id, text, mode = "queue", requestId = `supermesh:send:${randomUUID()}`) => {
		if (!text.trim()) throw new Error("empty_message");
		if (stopped$2) throw new Error("runtime_stopping");
		if (!await session.resolve(id)) throw new Error(await db.worker.findById(id) ? "worker_session_unavailable" : "unknown_session");
		const ctx = getServerContext(server);
		if (mode === "interrupt") await session.cancel(id, true);
		const live = ctx.agents.get(SessionId(id));
		if (mode === "recover" && live) {
			if (live.status === "running") return requestId;
			const goal = ctx.get("goals")?.get(live);
			for (const message of [...live.inbox.nextTurn, ...live.inbox.nextStep]) {
				const source = message.source;
				if (source.kind === "user" && typeof source.rpcId === "string" && source.rpcId.startsWith(`supermesh:recovery:${id}:`) && source.rpcId !== requestId) live.inbox.remove(message.id);
				if (goal?.phase === "active" && goal.activation === "disarmed" && source.kind === "goal" && source.goalId === goal.id && source.revision === goal.revision && typeof source.round === "number" && source.round > 0) live.inbox.remove(message.id);
			}
		}
		const target = mode === "interrupt" || mode === "recover" && live?.inbox.nextTurn.length ? "steer" : mode === "queue" || live?.status !== "running" ? "queue" : "steer";
		const admitted = await ctx.sessionController.prompt({
			sessionId: SessionId(id),
			requestId,
			mode: target,
			content: [{
				type: "text",
				text
			}]
		}, controller$2.signal);
		if (admitted && typeof admitted === "object" && "ok" in admitted && admitted.ok === false) throw new Error(`prompt_rejected: ${String(admitted.error ?? "unknown")}`);
		return requestId;
	}),
	async cancel(id, keepInbox = false) {
		(await resolveAgent(id)).cancel({
			kind: "hook",
			reason: "supermesh_cancel"
		}, { keepInbox });
	},
	async rename(id, title) {
		if (!await session.resolve(id)) throw new Error("unknown_session");
		await getServerContext(server).sessionController.rename({
			sessionId: SessionId(id),
			title
		});
	},
	async view(id, offset = 0, limit = 12e3) {
		if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 5e4) throw new Error("invalid_page");
		if (!await session.resolve(id)) throw new Error("unknown_session");
		const { events } = await getServerContext(server).sessionQuery.readSession(SessionId(id));
		const text = events.flatMap((event) => {
			if (event.type !== "user/message" && event.type !== "assistant/message") return [];
			return (event.type === "assistant/message" ? event.data.message : event.data).content.flatMap((part) => part.type === "text" ? [part.text] : []);
		}).join(String.fromCharCode(10, 10));
		const end = Math.min(text.length, offset + limit);
		return {
			text: text.slice(offset, end),
			next_offset: end < text.length ? end : null
		};
	},
	workspace: singlet("session:workspace", async () => {
		const ctx = getServerContext(server);
		await mkdir(DSH_WORKSPACE_HOME, { recursive: true });
		await retireLegacyWorkspace(ctx);
		return ctx.workspaceRegistry.create(DSH_WORKSPACE_HOME, "代理工作区");
	}),
	activate: (id) => resolveAgent(id),
	async lookup(id) {
		if (!await session.resolve(id)) return null;
		return getServerContext(server).agents.get(SessionId(id)) ?? null;
	},
	async history(id) {
		return getServerContext(server).sessionQuery.readSession(SessionId(id));
	},
	async lastActivity(id) {
		try {
			const { events } = await getServerContext(server).sessionQuery.readSession(SessionId(id));
			let latest = 0;
			for (const event of events) {
				const time = Number(event.time ?? 0);
				if (time > latest) latest = time;
			}
			return latest || null;
		} catch {
			return null;
		}
	},
	async receipts(id) {
		const { events } = await getServerContext(server).sessionQuery.readSession(SessionId(id));
		const receipts = [];
		let pending = [];
		for (const event of events) {
			if (event.type === "turn/start") pending = [];
			if (event.type === "user/message" && "rpcId" in event.data.source && typeof event.data.source.rpcId === "string") pending.push(event.data.source.rpcId);
			if (event.type === "turn/end" && event.data.reason.kind === "completed") {
				receipts.push(...pending.map((requestId) => ({
					requestId,
					consumedAt: new Date(event.time).toISOString()
				})));
				pending = [];
			}
		}
		return receipts;
	},
	isArchived(id) {
		return getServerContext(server).workspaceRegistry.archivedSessionIds.includes(SessionId(id));
	},
	/**
	* 核验会话是否仍是未被人工接管的专用 Worker 会话：
	* 出现非 supermesh 前缀的 user/retry 消息、斜杠命令（command/run）或人工中断（aborted(user)），
	* 说明人已经把它当普通会话使用，重派绝不能再往里灌派工指令。
	*/
	async isDedicatedWorker(id) {
		const identity = await session.resolve(id);
		if (!identity || identity.role !== "worker") return false;
		const ctx = getServerContext(server);
		const sid = SessionId(id);
		const { events } = await ctx.sessionQuery.readSession(sid);
		const live = ctx.agents.get(sid);
		if ((live ? [...live.inbox.nextTurn, ...live.inbox.nextStep] : []).some(isHumanUserMessage)) return false;
		for (const event of events) if (event.type === "user/message") {
			if (isHumanUserMessage(event.data)) return false;
		} else if (event.type === "agent/inbox/spliced") {
			if (event.data.inserted.some(isHumanUserMessage)) return false;
		} else if (event.type === "turn/end") {
			if (event.data.reason.kind === "aborted" && event.data.reason.reason.kind === "user") return false;
		} else if (event.type === "command/run") return false;
		return true;
	},
	/**
	* 会话里是否已经投递过派工指令。派工 prompt 的 rpcId 固定以
	* `supermesh:worker:<id>:` 开头：有记录说明 Worker 已经知道票号、标题和边界，
	* 重派只能发续跑通知，不能再把整条指令铺一遍。
	*/
	async dispatched(id) {
		const { events } = await getServerContext(server).sessionQuery.readSession(SessionId(id));
		const prefix = `supermesh:worker:${id}:`;
		return events.some((event) => {
			return (event.type === "user/message" ? [event.data] : event.type === "agent/inbox/spliced" ? event.data.inserted : []).some((message) => message.source.kind === "user" && "rpcId" in message.source && typeof message.source.rpcId === "string" && message.source.rpcId.startsWith(prefix));
		});
	},
	async activity(id) {
		const ctx = getServerContext(server);
		const activities = await ctx.waterfall("workspace/session-activity", { sessionId: SessionId(id) }, () => Promise.resolve([]));
		const state = await ctx.sessionController.state({ sessionId: SessionId(id) }, controller$2.signal);
		const agent = ctx.agents.get(SessionId(id));
		const goal = agent && activeWorkers.has(agent.id) ? ctx.get("goals")?.get(agent) : void 0;
		const continuing = goal?.phase === "active" && goal.activation === "armed" && goal.roundsStarted < goal.maxGoalRounds;
		return {
			running: state.running || continuing,
			background: activities.some((item) => String(item.kind) !== "turn"),
			queued: Boolean(state.queue?.length)
		};
	},
	async stop(id) {
		const ctx = getServerContext(server);
		await ctx.parallel("workspace/session-stop", { sessionId: SessionId(id) });
		const agent = ctx.agents.get(SessionId(id));
		if (agent) {
			agent.cancel({
				kind: "hook",
				reason: "supermesh_stop"
			}, { keepInbox: true });
			await agent.whenIdle();
		}
		if ((await session.activity(id)).background) throw new Error("background_stop_pending");
	}
});
/**
* 旧版本把「代理工作区」注册在 `.supermesh` 根本身，那里同时存着插件状态。
* 工作区路径不可改，只能删掉这条注册；目录与会话日志都保留，旧会话退化为未分组。
*/
async function retireLegacyWorkspace(ctx) {
	const legacy = await realpathNormalize(DSH_PLUGIN_HOME).catch(() => void 0);
	if (!legacy) return;
	for (const workspace of ctx.workspaceRegistry.list()) if (workspace.path === legacy) await ctx.workspaceRegistry.delete(workspace.id).catch(() => void 0);
}
async function bindWorkspace(id, cwd) {
	const ctx = getServerContext(server);
	const sid = SessionId(id);
	const directory = cwd ?? (await ctx.sessionQuery.readSession(sid)).session.cwd;
	if (!directory) return;
	const actual = await realpathNormalize(directory).catch(() => void 0);
	if (!actual) return;
	if (actual === await realpathNormalize(DSH_PLUGIN_HOME).catch(() => void 0)) return;
	for (const workspace of [await session.workspace(), ...ctx.workspaceRegistry.list()]) {
		if (workspace.sessionIds.includes(sid)) return;
		if (workspace.path !== actual) continue;
		await workspace.attachSession(sid).catch(() => void 0);
		return;
	}
	await (await ctx.workspaceRegistry.create(actual, basename(actual)).catch(() => void 0))?.attachSession(sid).catch(() => void 0);
}
function isHumanUserMessage(message) {
	if (message.source.kind !== "user" && message.source.kind !== "retry") return false;
	if (message.source.principal !== void 0) return true;
	if (typeof message.source.rpcId !== "string" || !message.source.rpcId) return false;
	return !message.source.rpcId.startsWith("supermesh:");
}
async function resolveAgent(id) {
	if (!await session.resolve(id)) throw new Error("unknown_session");
	const result = await getServerContext(server).sessionController.resolveAgent(SessionId(id));
	if ("error" in result) throw result.error;
	return result.agent;
}
// src/server/routes/agent.preset.get.ts
var agent_preset_get_default = defineHandler(async () => {
	const ctx = getServerContext(server);
	const [{ workerPreset }, list] = await Promise.all([setting.load(), ctx.agentPresets.list()]);
	const defaultId = ctx.agentPresets.defaultId ?? null;
	return {
		selected: workerPreset,
		defaultId,
		presets: list.filter((preset) => session.isWorkerPresetAllowed(preset.id)).map((preset) => ({
			id: preset.id,
			isDefault: preset.id === defaultId,
			...preset.name === void 0 ? {} : { name: preset.name },
			...preset.description === void 0 ? {} : { description: preset.description },
			...preset.broken === void 0 ? {} : { broken: preset.broken }
		}))
	};
});
// src/server/routes/agent.preset.patch.ts
var agent_preset_patch_default = defineHandler(async (event) => {
	const body = await readBody(event);
	if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).some((key) => key !== "preset") || body.preset !== null && typeof body.preset !== "string") throw new HTTPError({
		status: 400,
		message: "invalid_agent_preset"
	});
	const trimmed = typeof body.preset === "string" ? body.preset.trim() : "";
	const next = trimmed.length > 0 ? trimmed : null;
	if (next !== null) {
		if (!session.isWorkerPresetAllowed(next)) throw new HTTPError({
			status: 400,
			message: "invalid_agent_preset"
		});
		const ctx = getServerContext(server);
		try {
			const resolved = await ctx.agentPresets.resolve(next);
			if (resolved.broken) throw new Error(resolved.broken);
		} catch (error) {
			throw new HTTPError({
				status: 400,
				message: `unresolved_agent_preset: ${error instanceof Error ? error.message : String(error)}`
			});
		}
	}
	return { selected: (await setting.save({ workerPreset: next })).workerPreset };
});
// src/server/routes/ask.[id].answer.post.ts
var ask__id__answer_post_default = defineHandler(async (event) => {
	const id = getRouterParam(event, "id", { decode: true });
	const body = await readBody(event);
	const validDecision = body?.decision === void 0 || body?.decision === "approve" || body?.decision === "reject";
	const validAnswer = body?.answer === void 0 || typeof body.answer === "string";
	const rawAnswer = typeof body?.answer === "string" ? body.answer.trim() : "";
	if (!id?.trim() || !body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).some((key) => key !== "answer" && key !== "decision") || !validDecision || !validAnswer || !rawAnswer && !body.decision) throw new HTTPError({
		status: 400,
		message: "answer_required"
	});
	const current = await db.inbox.findById(id);
	if (!current) throw new HTTPError({
		status: 404,
		message: "not_found"
	});
	if (current.type !== "user" || current.kind !== "ask") throw new HTTPError({
		status: 403,
		message: "scope_denied"
	});
	if (![
		"worker",
		"manager",
		"supervisor",
		"orchestrator"
	].includes(current.origin)) throw new HTTPError({
		status: 409,
		message: "unsupported_reply_target"
	});
	if (!isOpenAsk(current)) throw new HTTPError({
		status: 409,
		message: "already_answered"
	});
	const approval = await lookupTicketApproval(id);
	if (approval && approval.status === "pending") {
		const decision = body.decision ?? parseApprovalTextReply(rawAnswer)?.decision;
		if (decision) {
			const result = await decideTicketApproval({
				askId: id,
				decision,
				origin: "web",
				actorName: "Web 用户",
				answerText: rawAnswer || void 0
			});
			if (!result.ok) throw new HTTPError({
				status: 409,
				message: result.reason ?? "already_answered"
			});
			return await db.inbox.findById(id) ?? current;
		}
	}
	if (!rawAnswer) throw new HTTPError({
		status: 400,
		message: "answer_required"
	});
	const answer = await db.inbox.answerByUser(id, rawAnswer, (/* @__PURE__ */ new Date()).toISOString());
	if (!answer) throw new HTTPError({
		status: 409,
		message: "already_answered"
	});
	await inbox.deliverAnswers();
	return answer;
});
// src/server/routes/channel.[id].administrators.put.ts
var channel__id__administrators_put_default = defineHandler(async (event) => {
	const id = getRouterParam(event, "id", { decode: true });
	const body = await readBody(event);
	if (!id?.trim() || !body || typeof body !== "object" || Array.isArray(body) || !Array.isArray(body.administrators) || Object.keys(body).some((key) => key !== "administrators")) throw new HTTPError({
		status: 400,
		message: "invalid_administrators"
	});
	try {
		return {
			channelId: id,
			administrators: await administrator.setForChannel(id, body.administrators)
		};
	} catch (error) {
		if (error instanceof TypeError) throw new HTTPError({
			status: 400,
			message: error.message
		});
		throw error;
	}
});
// src/channel/_shared/proxy.ts
async function channelProxyEnvironment(url, inherited) {
	const env = { ...inherited };
	const overlay = proxyEnvironmentForChild();
	const explicit = Object.entries(inherited).some(([name, value]) => /^(?:https?|all)_proxy$/i.test(name) && Boolean(value?.trim()));
	for (const [name, value] of Object.entries(overlay)) if (value === void 0) delete env[name];
	else env[name] = value;
	if (process.platform !== "win32" || explicit || Object.keys(overlay).length) return env;
	const settings = await new Promise((resolve) => {
		execFile("reg.exe", ["query", "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings"], {
			windowsHide: true,
			timeout: 3e3,
			maxBuffer: 65536
		}, (error, stdout) => resolve(error ? "" : stdout));
	});
	if (!/^\s*ProxyEnable\s+REG_DWORD\s+0x0*1\s*$/im.test(settings)) return env;
	if ((/^\s*ProxyOverride\s+REG_SZ\s+(\S.*)$/im.exec(settings)?.[1].trim())?.split(";").some((pattern) => bypasses(url.hostname, pattern.trim()))) return env;
	const raw = /^\s*ProxyServer\s+REG_SZ\s+(\S.*)$/im.exec(settings)?.[1].trim();
	if (!raw) return env;
	const selected = raw.includes("=") ? raw.split(";").map((part) => part.trim()).find((part) => part.toLowerCase().startsWith(`${url.protocol.slice(0, -1)}=`))?.slice(url.protocol.length) : raw;
	if (!selected) return env;
	try {
		const proxy = new URL(selected.includes("://") ? selected : `http://${selected}`);
		if (!["http:", "https:"].includes(proxy.protocol) || !proxy.hostname || proxy.pathname !== "/" || proxy.search || proxy.hash) return env;
		env.HTTP_PROXY = proxy.href;
		env.HTTPS_PROXY = proxy.href;
		delete env.http_proxy;
		delete env.https_proxy;
	} catch {}
	return env;
}
function bypasses(hostname, pattern) {
	if (!pattern) return false;
	if (pattern.toLowerCase() === "<local>") return !hostname.includes(".") && !hostname.includes(":");
	const escaped = pattern.replace(/[|\\{}()[\]^$+?.]/g, "\\$&").replaceAll("*", ".*");
	return new RegExp(`^${escaped}$`, "i").test(hostname);
}
// src/service/devops.verification.ts
function verificationRequest(kind, site, token) {
	return {
		endpoint: kind === "github" ? new URL("https://api.github.com/user") : new URL("/api/v4/user", site),
		headers: kind === "github" ? {
			authorization: `Bearer ${token}`,
			accept: "application/vnd.github+json"
		} : {
			"private-token": token,
			"accept": "application/json"
		}
	};
}
// src/service/shell.ts
const directory = join(DSH_PLUGIN_HOME, "role-cli");
const bin = join(directory, "bin");
const gitconfig = join(directory, "gitconfig");
const tokens = [
	"GH_TOKEN",
	"GITHUB_TOKEN",
	"GH_ENTERPRISE_TOKEN",
	"GITHUB_ENTERPRISE_TOKEN",
	"GITLAB_TOKEN",
	"GLAB_TOKEN",
	"OAUTH_TOKEN",
	"CI_JOB_TOKEN"
];
const cleared = [
	...tokens,
	"GIT_DIR",
	"GIT_WORK_TREE",
	"GIT_INDEX_FILE",
	"GIT_PREFIX",
	"GIT_COMMON_DIR",
	"GIT_OBJECT_DIRECTORY",
	"GIT_ALTERNATE_OBJECT_DIRECTORIES",
	"GIT_NAMESPACE",
	"GIT_CONFIG",
	"GIT_CONFIG_COUNT",
	"GIT_CONFIG_PARAMETERS",
	"SSH_ASKPASS",
	"GIT_AUTHOR_NAME",
	"GIT_AUTHOR_EMAIL",
	"GIT_COMMITTER_NAME",
	"GIT_COMMITTER_EMAIL"
];
/** 角色会话标记：由 `ctx.shellEnv` 按调用会话注入，shim 只在这个变量存在时才切到 bot 身份。 */
const ROLE_MARKER = "DSH_SUPERMESH_ROLE";
/** `gh-default` 只接受自动合并的两条命令，其它子命令一律拒绝。 */
const AUTO_MERGE_REJECT = "gh-default only allows auto-merge: pr merge --auto --merge --match-head-commit SHA --repo OWNER/REPO, or pr merge --disable-auto. Publish with the bot gh.";
let restore;
let writing = Promise.resolve();
let basePath = "";
const shell = defineService({
	async start() {
		if (restore) throw new Error("shell_already_started");
		basePath = (process.env.PATH ?? "").split(delimiter).filter((path) => resolve(path).toLowerCase() !== resolve(bin).toLowerCase()).join(delimiter);
		await refresh();
		const ctx = getServerContext(server);
		const active = new AsyncLocalStorage();
		const disposers = [ctx.shellEnv.register({
			name: "supermesh-role",
			variables: { DSH_SUPERMESH_ROLE: { description: "Supermesh 角色会话标记。" } },
			resolve: (execution) => {
				const agent = execution.agent;
				const role = agent ? session.roleOf(agent) : null;
				return role ? { DSH_SUPERMESH_ROLE: role } : {};
			}
		})];
		const dispose = () => {
			for (const remove of disposers.reverse()) remove();
			active.disable();
		};
		try {
			disposers.push(ctx.tools.guard(({ agent, name, arguments: args, host }) => {
				if (name !== "pwsh" && name !== "bash" && name !== "run_code" || !agent || !session.roleOf(agent)) return;
				if (name === "run_code") {
					if (args && typeof args === "object" && "code" in args && typeof args.code === "string" && /\b(?:execFile|spawn)(?:Sync)?\s*\(\s*['"`](?:git|gh|glab)(?:\.exe)?['"`]/i.test(args.code)) return "请通过本机 Shell 工具执行 Git 和平台 CLI，直接启动子进程没有机器人环境。";
					return;
				}
				if (host) return "Supermesh 机器人身份只在本机 Shell 可用。";
				if (!args || typeof args !== "object" || !("command" in args) || typeof args.command !== "string") return "缺少 Shell 命令。";
				if (writesAuthentication(args.command)) return "禁止持久化 Git 凭据或更改 CLI 登录。认证失败时请上报，不要修改仓库或全局配置。";
			}));
			disposers.push(ctx.on("tools/execute", ({ name, agent }, next) => {
				if ((name === "pwsh" || name === "bash") && agent && session.roleOf(agent)) return active.run(name, next);
				return next();
			}));
			disposers.push(ctx.on("internal/get", (_ctx, key, _error, next) => {
				const dialect = key === "shell" && active.getStore();
				if (!dialect) return next();
				return roleShell(next(), dialect);
			}));
			restore = dispose;
		} catch (error) {
			dispose();
			throw error;
		}
		return async () => {
			const release = restore;
			restore = void 0;
			release?.();
			await writing;
		};
	},
	commandEnvironment() {
		return { ...process.env };
	},
	refresh() {
		if (!restore) return Promise.resolve();
		const next = writing.then(refresh);
		writing = next.catch(() => void 0);
		return next;
	}
});
function roleShell(executor, dialect) {
	const resolveRequest = (request) => {
		if (!request.dshEnv?.DSH_SUPERMESH_ROLE) return executor.resolve(request);
		return executor.resolve({
			...request,
			command: initialization(dialect) + request.command,
			env: {
				...request.env,
				PATH: [bin, basePath].join(delimiter),
				GIT_CONFIG_GLOBAL: gitconfig,
				GIT_CONFIG_NOSYSTEM: "1",
				GIT_ASKPASS: "",
				GIT_TERMINAL_PROMPT: "0",
				GH_CONFIG_DIR: join(directory, "gh"),
				GLAB_CONFIG_DIR: join(directory, "glab"),
				GLAB_USE_KEYRING: "false"
			}
		});
	};
	return new Proxy(executor, { get(target, property) {
		if (property === "resolve") return resolveRequest;
		if (property === "execute") return target.execute.bind(target);
		return Reflect.get(target, property);
	} });
}
function writesAuthentication(command) {
	return command.replaceAll(/["'`]/g, "").split(/[;&|\n]/).some((part) => {
		if (/\b(?:gh|glab)(?:\.exe|\.cmd)?\s+auth\s+(?:setup-git|login|logout|switch|refresh)\b/i.test(part)) return true;
		const words = part.toLowerCase().trim().split(/\s+/);
		const git = words.findIndex((word) => /(?:^|[\\/])git(?:\.exe)?$/.test(word));
		const config = words.indexOf("config", git + 1);
		if (git < 0 || config < 0) return false;
		for (const word of words.slice(config + 1)) {
			if (/^(?:--get(?:-all|-regexp|-urlmatch)?|--list|get|list)$/.test(word)) return false;
			if (/^(?:credential\.|http\..*extraheader|include(?:if)?\.)/.test(word)) return true;
		}
		return false;
	});
}
async function refresh() {
	const [github, gitlab, views, projects] = await Promise.all([
		channel.connection("github"),
		channel.connection("gitlab"),
		channel.list(),
		db.project.listAll()
	]);
	await Promise.all([
		bin,
		join(directory, "gh"),
		join(directory, "glab")
	].map((path) => mkdir(path, {
		recursive: true,
		mode: 448
	})));
	const gitlabSite = new URL(gitlab.host ?? "https://gitlab.com");
	const gitlabHost = gitlabSite.host;
	const bot = (kind) => views.find((view) => view.id === kind)?.accounts.find((account) => account.role === "bot")?.name ?? "";
	await own(join(directory, "gh", "hosts.yml"), JSON.stringify(github.enabled && github.token ? { "github.com": {
		oauth_token: github.token,
		user: bot("github"),
		git_protocol: "https"
	} } : {}));
	await own(join(directory, "glab", "config.yml"), JSON.stringify({
		git_protocol: "https",
		hosts: gitlab.enabled && gitlab.token ? { [gitlabHost]: {
			token: gitlab.token,
			user: bot("gitlab"),
			api_protocol: gitlabSite.protocol.slice(0, -1),
			git_protocol: "https"
		} } : {}
	}));
	const shellPath = shellPathOf(basePath);
	for (const cli of ["gh", "glab"]) {
		const connection = cli === "gh" ? github : gitlab;
		if (!connection.enabled || !connection.token) {
			await own(join(bin, cli), `#!/bin/sh\necho '${cli} bot is disabled' >&2\nexit 1\n`, 448);
			await own(join(bin, `${cli}.cmd`), `@echo off\r\necho ${cli} bot is disabled 1>&2\r\nexit /b 1\r\n`, 448);
			continue;
		}
		const executable = await nativeCli(cli);
		const configKey = cli === "gh" ? "GH_CONFIG_DIR" : "GLAB_CONFIG_DIR";
		const hostKey = cli === "gh" ? "GH_HOST" : "GITLAB_HOST";
		const host = cli === "gh" ? "github.com" : gitlabHost;
		const keyringKeys = cli === "glab" ? ["GLAB_USE_KEYRING"] : [];
		const botEnv = [
			...tokens.map((key) => `unset ${key}`),
			`export PATH=${quote(shellPath)}`,
			`export ${configKey}=${quote(join(directory, cli).replaceAll("\\", "/"))}`,
			`export ${hostKey}=${quote(host)}`,
			...keyringKeys.map((key) => `export ${key}=false`)
		];
		await own(join(bin, cli), [
			"#!/bin/sh",
			`if [ -z "$${ROLE_MARKER}" ]; then exec ${executable ? quote(executable.replaceAll("\\", "/")) : "exit 127"} "$@"; fi`,
			...botEnv,
			executable ? `exec ${quote(executable.replaceAll("\\", "/"))} "$@"` : `echo '${cli} is not installed' >&2; exit 127`,
			""
		].join("\n"), 448);
		const cmd = (value) => value.replaceAll("%", "%%");
		const botCmd = [
			...tokens.map((key) => `set "${key}="`),
			`set "PATH=${cmd(basePath)}"`,
			`set "${configKey}=${cmd(join(directory, cli))}"`,
			`set "${hostKey}=${host}"`,
			...keyringKeys.map((key) => `set "${key}=false"`)
		];
		await own(join(bin, `${cli}.cmd`), [
			"@echo off",
			"setlocal",
			`if not defined ${ROLE_MARKER} goto plain`,
			...botCmd,
			executable ? `"${cmd(executable)}" %*` : `echo ${cli} is not installed 1>&2 & exit /b 127`,
			"exit /b %errorlevel%",
			":plain",
			executable ? `"${cmd(executable)}" %*` : `echo ${cli} is not installed 1>&2 & exit /b 127`,
			"exit /b %errorlevel%",
			""
		].join("\r\n"), 448);
	}
	const nativeGh = await nativeCli("gh");
	const escaping = [
		"GH_CONFIG_DIR",
		"GH_HOST",
		...tokens
	];
	const shGuard = [
		"gh_allowed=",
		"if [ \"$1\" = pr ] && [ \"$2\" = merge ]; then",
		"  gh_auto=; gh_merge=; gh_match=; gh_disable=",
		"  for gh_arg in \"$@\"; do",
		"    case \"$gh_arg\" in",
		"      --auto) gh_auto=1 ;;",
		"      --merge) gh_merge=1 ;;",
		"      --match-head-commit) gh_match=1 ;;",
		"      --disable-auto) gh_disable=1 ;;",
		"    esac",
		"  done",
		"  if [ -n \"$gh_disable\" ] || { [ -n \"$gh_auto\" ] && [ -n \"$gh_merge\" ] && [ -n \"$gh_match\" ]; }; then gh_allowed=1; fi",
		"fi",
		`if [ -z "$gh_allowed" ]; then echo ${quote(AUTO_MERGE_REJECT)} >&2; exit 1; fi`
	];
	const cmdGuard = [
		"if /I not \"%~1\"==\"pr\" goto reject",
		"if /I not \"%~2\"==\"merge\" goto reject",
		"set \"GH_AUTO=\"",
		"set \"GH_MERGE=\"",
		"set \"GH_MATCH=\"",
		"set \"GH_DISABLE=\"",
		":guard",
		"if \"%~1\"==\"\" goto guard_done",
		"if /I \"%~1\"==\"--auto\" set \"GH_AUTO=1\"",
		"if /I \"%~1\"==\"--merge\" set \"GH_MERGE=1\"",
		"if /I \"%~1\"==\"--match-head-commit\" set \"GH_MATCH=1\"",
		"if /I \"%~1\"==\"--disable-auto\" set \"GH_DISABLE=1\"",
		"shift",
		"goto guard",
		":guard_done",
		"if defined GH_DISABLE goto allow",
		"if defined GH_AUTO if defined GH_MERGE if defined GH_MATCH goto allow",
		":reject",
		`echo ${AUTO_MERGE_REJECT} 1>&2`,
		"exit /b 1",
		":allow"
	];
	await own(join(bin, "gh-default"), [
		"#!/bin/sh",
		`if [ -z "$${ROLE_MARKER}" ]; then exec ${nativeGh ? quote(nativeGh.replaceAll("\\", "/")) : "exit 127"} "$@"; fi`,
		...shGuard,
		...escaping.map((key) => `unset ${key}`),
		`export PATH=${quote(shellPath)}`,
		nativeGh ? `exec ${quote(nativeGh.replaceAll("\\", "/"))} "$@"` : "echo gh is not installed >&2; exit 127",
		""
	].join("\n"), 448);
	await own(join(bin, "gh-default.cmd"), [
		"@echo off",
		"setlocal",
		`if not defined ${ROLE_MARKER} goto plain`,
		...cmdGuard,
		...escaping.map((key) => `set "${key}="`),
		`set "PATH=${basePath.replaceAll("%", "%%")}"`,
		nativeGh ? `"${nativeGh.replaceAll("%", "%%")}" %*` : "echo gh is not installed 1>&2 & exit /b 127",
		"exit /b %errorlevel%",
		":plain",
		nativeGh ? `"${nativeGh.replaceAll("%", "%%")}" %*` : "echo gh is not installed 1>&2 & exit /b 127",
		"exit /b %errorlevel%",
		""
	].join("\r\n"), 448);
	const gitQuote = (value) => JSON.stringify(value);
	const cliPath = (cli) => quote(join(bin, cli).replaceAll("\\", "/"));
	const lines = [
		"[user]",
		"	useConfigOnly = true",
		"[credential]",
		"	helper =",
		"[credential \"https://github.com\"]",
		`\thelper = ${gitQuote(`!${cliPath("gh")} auth git-credential`)}`,
		`[credential "${gitlabSite.origin}"]`,
		`\thelper = ${gitQuote(`!f() { if test "$1" = get; then token=$( ${cliPath("glab")} config get token --host ${quote(gitlabHost)} ) || exit; test -n "$token" || exit; printf 'username=oauth2\\npassword=%s\\n' "$token"; fi; }; f`)}`,
		"[url \"https://github.com/\"]",
		"	insteadOf = git@github.com:",
		"	insteadOf = ssh://git@github.com/",
		`[url "${gitlabSite.origin}/"]`,
		`\tinsteadOf = git@${gitlabHost}:`,
		`\tinsteadOf = ssh://git@${gitlabHost}/`,
		"[filter \"lfs\"]",
		"	clean = git-lfs clean -- %f",
		"	smudge = git-lfs smudge -- %f",
		"	process = git-lfs filter-process",
		"	required = true"
	];
	for (const project of projects) {
		if (!project.remoteUrl) continue;
		const metadata = views.find((view) => view.id === (/github\.com[:/]/i.test(project.remoteUrl) ? "github" : "gitlab"));
		if (!metadata?.commitName || !metadata.commitEmail) continue;
		const identity = join(directory, `${project.id}.gitconfig`);
		await own(identity, `[user]\n\tname = ${gitQuote(metadata.commitName)}\n\temail = ${gitQuote(metadata.commitEmail)}\n`);
		const repositoryGitdir = join(project.directory, ".git").replaceAll("\\", "/");
		for (const pattern of [repositoryGitdir, `${repositoryGitdir}/`]) lines.push(`[includeIf ${gitQuote(`gitdir/i:${pattern}`)}]`, `\tpath = ${gitQuote(identity)}`);
	}
	await own(gitconfig, `${lines.join("\n")}\n`);
}
function initialization(dialect) {
	const check = String.raw`git config --show-scope --name-only --get-regexp '^(credential\..*|http\..*extraheader)$'`;
	const conflict = "Supermesh: cannot verify isolated credentials; check local/worktree Git configuration.";
	if (dialect === "pwsh") return [
		...cleared.map((key) => `$env:${key} = $null`),
		`$supermeshScopes = ${check}`,
		`if ($LASTEXITCODE -ne 0 -or $supermeshScopes -match '^(local|worktree)\\s') { throw '${conflict}' }`,
		""
	].join("\r\n");
	return [
		`unset ${cleared.join(" ")}`,
		`supermesh_scopes=$(${check}) || exit 1`,
		`if [[ $supermesh_scopes =~ (^|[[:space:]])(local|worktree)[[:space:]] ]]; then echo '${conflict}' >&2; exit 1; fi`,
		""
	].join("\n");
}
function shellPathOf(value) {
	if (process.platform !== "win32") return value;
	return value.split(delimiter).map((path) => path.replaceAll("\\", "/").replace(/^([a-z]):/i, (_, drive) => `/${drive.toLowerCase()}`)).join(":");
}
async function nativeCli(cli) {
	for (const folder of basePath.split(delimiter)) {
		if (!folder) continue;
		const executable = join(folder, process.platform === "win32" ? `${cli}.exe` : cli);
		try {
			await access$1(executable);
			return executable;
		} catch (error) {
			if (!(error instanceof Error) || !("code" in error) || error.code !== "ENOENT") throw error;
		}
	}
}
async function own(path, content, mode = 384) {
	const temporary = `${path}.${process.pid}.tmp`;
	await writeFile(temporary, content, { mode });
	await rename(temporary, path);
}
function quote(value) {
	return `'${value.replaceAll("'", "'\\''")}'`;
}
// src/service/devops.ts
const authentications = /* @__PURE__ */ new Map();
const active = /* @__PURE__ */ new Map();
const lifetime = 6e5;
const devops = defineService({
	async start(channelId, host) {
		if (isChatChannelId(channelId)) return chat.startAuth(channelId);
		if (channelId !== "github" && channelId !== "gitlab") throw new TypeError("channel_unsupported");
		const origin = host !== void 0 ? site(channelId, host) : channelId === "github" ? "https://github.com" : void 0;
		const pending = active.get(channelId);
		if (pending) {
			if (origin && pending.origin && origin !== pending.origin) throw new Error("channel_auth_in_progress");
			return snapshot(pending);
		}
		prune();
		const task = {
			view: {
				id: randomUUID(),
				channelId,
				status: "pending",
				output: channelId === "github" ? "Waiting for GitHub authorization." : "Waiting for GitLab device authorization (GitLab 17.9+)."
			},
			origin,
			controller: new AbortController(),
			done: Promise.resolve()
		};
		const dispose = getServerContext(server).effect(() => () => cancel(task), "supermesh:devops");
		authentications.set(task.view.id, task);
		active.set(channelId, task);
		task.done = Promise.resolve().then(() => authenticate(task)).finally(() => {
			active.delete(channelId);
			task.finishedAt = Date.now();
		});
		task.done.then(() => dispose());
		return snapshot(task);
	},
	lookup(channelId, authenticationId) {
		if (isChatChannelId(channelId)) return chat.lookupAuth(channelId, authenticationId);
		prune();
		const task = authentications.get(authenticationId);
		return task?.view.channelId === channelId ? snapshot(task) : null;
	},
	async cancel(channelId) {
		if (isChatChannelId(channelId)) {
			await chat.cancelAuth(channelId);
			return;
		}
		if (channelId !== "github" && channelId !== "gitlab") throw new TypeError("channel_unsupported");
		const pending = active.get(channelId);
		if (pending) await cancel(pending);
	},
	async cleanup() {
		await Promise.all([...[...active.values()].map(cancel), chat.stop()]);
	},
	save(kind, patch) {
		if (isChatChannelId(kind)) return channel.serialize(() => chat.saveConfig(kind, patch));
		return channel.serialize(() => save(kind, patch)).then(async (view) => {
			const { shell } = await import("./shell-KliFGkz9.js");
			await shell.refresh();
			return view;
		});
	},
	removeCredentials(kind) {
		if (isChatChannelId(kind)) return channel.serialize(() => chat.removeCredentials(kind));
		return channel.serialize(() => removeCredentials(kind)).then(async (view) => {
			const { shell } = await import("./shell-KliFGkz9.js");
			await shell.refresh();
			return view;
		});
	}
});
async function removeCredentials(kind) {
	if (kind !== "github" && kind !== "gitlab") throw new TypeError("channel_unsupported");
	const previous = await channel.clearCredential(kind);
	try {
		await db.channel.removeCredentials(kind);
	} catch {
		if (previous) await channel.storeCredential(kind, previous);
		throw new Error("channel_credentials_delete_failed");
	}
	return (await channel.list()).find((item) => item.kind === kind);
}
async function save(kind, patch) {
	if (kind !== "github" && kind !== "gitlab") throw new TypeError("channel_unsupported");
	if (!patch || typeof patch !== "object" || Array.isArray(patch) || Object.keys(patch).some((key) => ![
		"host",
		"enabled",
		"commitName",
		"commitEmail",
		"token"
	].includes(key)) || patch.enabled !== void 0 && typeof patch.enabled !== "boolean" || [
		"host",
		"commitName",
		"commitEmail",
		"token"
	].some((key) => patch[key] !== void 0 && typeof patch[key] !== "string")) throw new TypeError("invalid_channel_config");
	if (patch.token !== void 0 && (!patch.token.trim() || patch.token.length > 8192 || /[\r\n]/.test(patch.token))) throw new TypeError("invalid_channel_token");
	if ((patch.commitName?.length ?? 0) > 200 || (patch.commitEmail?.length ?? 0) > 254 || /[\r\n]/.test((patch.commitName ?? "") + (patch.commitEmail ?? "")) || patch.commitEmail && !/^[^\s@]+@[^\s@][^\s.@]*\.[^\s@]+$/.test(patch.commitEmail.trim())) throw new TypeError("invalid_commit_identity");
	const current = (await channel.list()).find((item) => item.kind === kind);
	let url;
	try {
		url = new URL(patch.host ?? current.host ?? (kind === "github" ? "https://github.com" : "https://gitlab.com"));
	} catch {
		throw new TypeError("invalid_channel_host");
	}
	if (!(url.protocol === "https:" || kind === "gitlab" && url.protocol === "http:") || url.username || url.password || url.search || url.hash || url.pathname !== "/" || kind === "github" && url.origin !== "https://github.com") throw new TypeError("invalid_channel_host");
	const hostChanged = kind === "gitlab" && url.origin !== new URL(current.host ?? "https://gitlab.com").origin;
	const token = patch.token?.trim();
	let account;
	if (hostChanged && (current.hasCredential || current.accounts.length > 0) && !token) throw new TypeError("channel_account_required");
	if (token) account = await verify(kind, url, token);
	const enabled = patch.enabled ?? (Boolean(account) || current.enabled);
	if (enabled && !account && !current.accounts.some((account) => account.role === "bot" && account.status === "online")) throw new TypeError("channel_account_required");
	let identity = account;
	if (!identity && !current.providerId && (patch.commitName !== void 0 || patch.commitEmail !== void 0)) {
		const stored = await channel.resolveCredential(kind);
		if (stored) identity = await verify(kind, url, stored).catch(() => void 0);
	}
	const providerId = identity?.providerId ?? current.providerId;
	const login = identity?.name ?? current.accounts.find((account) => account.role === "bot")?.name ?? "";
	const commitEmail = (patch.commitEmail?.trim() ?? current.commitEmail) || noreplyEmail(kind, login, providerId, url.origin);
	const previous = token ? await channel.storeCredential(kind, token) : void 0;
	try {
		await db.channel.saveConfiguration(kind, current.name, kind === "gitlab" ? url.origin : null, enabled, {
			commitName: patch.commitName?.trim() ?? current.commitName,
			commitEmail,
			providerId
		}, account, ...hostChanged ? [true] : []);
	} catch {
		if (token) {
			if (previous) await channel.storeCredential(kind, previous);
			else await channel.clearCredential(kind);
		}
		throw new Error("channel_save_failed");
	}
	return (await channel.list()).find((item) => item.kind === kind);
}
async function verify(kind, url, token) {
	const { endpoint, headers } = verificationRequest(kind, url, token);
	const env = await channelProxyEnvironment(endpoint, process.env);
	const dispatcher = await createRouteDispatcher({ get: (name) => env[name] === void 0 ? void 0 : { value: env[name] } }, { allowH2: false });
	try {
		let response;
		try {
			response = await fetch$1(endpoint, {
				dispatcher,
				headers,
				signal: AbortSignal.timeout(15e3),
				redirect: "error"
			});
		} catch {
			throw new Error("channel_verification_failed");
		}
		if (!response.ok) {
			await response.body?.cancel();
			throw new Error(response.status === 401 ? "channel_auth_failed" : "channel_verification_failed");
		}
		let identity;
		try {
			identity = await response.json();
		} catch {
			throw new Error("channel_verification_failed");
		}
		if (!identity || typeof identity !== "object" || Array.isArray(identity)) throw new Error("channel_verification_failed");
		const user = identity;
		const login = kind === "github" ? user.login : user.username ?? user.name;
		if (typeof login !== "string" || !login.trim() || login.length > 200 || /[\r\n]/.test(login)) throw new Error("channel_verification_failed");
		const id = user.id;
		if (typeof id !== "number" && typeof id !== "string") throw new Error("channel_verification_failed");
		const providerId = String(id);
		if (!/^\d+$/.test(providerId)) throw new Error("channel_verification_failed");
		return {
			name: login.trim(),
			avatar: null,
			providerId
		};
	} finally {
		await dispatcher.close();
	}
}
function snapshot(task) {
	return {
		...task.view,
		...task.view.account ? { account: { ...task.view.account } } : {}
	};
}
function prune() {
	for (const [id, task] of authentications) if (task.finishedAt && (Date.now() - task.finishedAt > lifetime || authentications.size >= 32)) authentications.delete(id);
}
async function cancel(task) {
	if (!task.finishedAt) task.controller.abort();
	await task.done;
}
async function authenticate(task) {
	const directory = join(DSH_PLUGIN_HOME, `${task.view.channelId}-auth`, task.view.id);
	let env = Object.fromEntries(Object.entries(shell.commandEnvironment()).filter(([key]) => key === "GITLAB_CLIENT_ID" || !/^(?:GH_|GITHUB_|GLAB_|GITLAB_|OAUTH_TOKEN$|CI_JOB_TOKEN$|GL_HOST$|BROWSER$|API_PROTOCOL$|SKIP_TLS_VERIFY$|NO_PROMPT$|PROMPT_DISABLED$)/i.test(key)));
	env.GH_CONFIG_DIR = directory;
	env.GLAB_CONFIG_DIR = directory;
	env.GH_HOST = "github.com";
	env.GH_BROWSER = `"${process.execPath.replaceAll("\\", "/")}" -e "process.exit(0)"`;
	env.ELECTRON_RUN_AS_NODE = "1";
	env.GLAB_BROWSER = env.GH_BROWSER;
	env.GLAB_CHECK_UPDATE = "false";
	env.GLAB_SKIP_TLS_VERIFY = "false";
	env.GLAB_API_PROTOCOL = "https";
	env.GLAB_USE_KEYRING = "false";
	env.GH_PAGER = "cat";
	env.NO_COLOR = "1";
	const timeout = setTimeout(() => task.controller.abort(), lifetime);
	timeout.unref();
	try {
		task.controller.signal.throwIfAborted();
		await mkdir(directory, {
			recursive: true,
			mode: 448
		});
		if (!task.origin) task.origin = site(task.view.channelId, (await channel.list()).find((item) => item.id === task.view.channelId)?.host ?? "https://gitlab.com");
		env = await channelProxyEnvironment(new URL(task.origin), env);
		const hostname = new URL(task.origin).host;
		const args = task.view.channelId === "github" ? [
			"auth",
			"login",
			"--hostname",
			hostname,
			"--git-protocol",
			"https",
			"--web",
			"--insecure-storage"
		] : [
			"auth",
			"login",
			"--hostname",
			hostname,
			"--git-protocol",
			"https",
			"--api-protocol",
			"https",
			"--device",
			"--insecure-storage"
		];
		if (task.view.channelId === "gitlab") throw new TypeError("channel_gitlab_token_only");
		await command(task, args, env, true);
		task.controller.signal.throwIfAborted();
		const token = (await command(task, task.view.channelId === "github" ? [
			"auth",
			"token",
			"--hostname",
			hostname
		] : [
			"config",
			"get",
			"token",
			"--host",
			hostname
		], env, false)).trim();
		if (!token || token.length > 8192 || /[\r\n]/.test(token)) throw new Error("channel_auth_token_failed");
		task.controller.signal.throwIfAborted();
		const account = (await devops.save(task.view.channelId, {
			token,
			...task.view.channelId === "gitlab" ? { host: task.origin } : {}
		})).accounts.find((account) => account.role === "bot");
		if (!account) throw new Error("channel_auth_verification_failed");
		task.view.account = { login: account.name };
		task.view.status = "succeeded";
	} catch (error) {
		task.view.status = "failed";
		const missing = error instanceof Error && error.code === "ENOENT";
		task.view.error = task.controller.signal.aborted ? "channel_auth_cancelled" : missing ? task.view.channelId === "github" ? "gh_missing" : "glab_missing" : task.networkTimeout ? "channel_auth_network_timeout" : "channel_auth_failed";
		publish(task.view, missing ? `Required CLI is not installed: ${task.view.channelId === "github" ? "gh" : "glab"}.` : task.controller.signal.aborted ? "Authentication cancelled." : task.networkTimeout ? `连接授权服务器超时，尚未完成登录。${env.HTTPS_PROXY || env.https_proxy || env.HTTP_PROXY || env.http_proxy ? "CLI已继承代理配置（宿主或Windows已启用配置），请检查代理连通性及绕过规则。" : "CLI未收到HTTP(S)代理配置，当前使用直连；请检查宿主或Windows系统代理设置。"}终端可登录不代表宿主子进程使用相同网络路径。` : "Authentication failed. Review the CLI output above.");
	} finally {
		clearTimeout(timeout);
		try {
			await rm(directory, {
				recursive: true,
				force: true
			});
		} catch {
			if (task.view.status !== "succeeded") task.view.status = "failed";
			task.view.error = "channel_auth_cleanup_failed";
		}
	}
}
function command(task, args, env, login) {
	return new Promise((resolve, reject) => {
		task.controller.signal.throwIfAborted();
		const child = spawn(task.view.channelId === "github" ? "gh" : "glab", args, {
			env,
			cwd: env.GH_CONFIG_DIR,
			windowsHide: true,
			stdio: [
				"pipe",
				"pipe",
				"pipe"
			],
			signal: task.controller.signal
		});
		let output = "";
		const stdout = lines(task);
		const stderr = lines(task);
		let failure;
		let force;
		const abort = () => {
			force = setTimeout(() => child.kill("SIGKILL"), 1e3);
			force.unref();
		};
		task.controller.signal.addEventListener("abort", abort, { once: true });
		child.on("error", (error) => {
			failure = error;
		});
		child.stdin.on("error", () => {});
		child.stdout.on("data", (chunk) => {
			if (login) stdout.write(chunk);
			else {
				output = (output + chunk.toString("utf8")).slice(0, 8193);
				if (output.length > 8192) {
					failure = /* @__PURE__ */ new Error("channel_auth_output_limit");
					task.controller.abort();
				}
			}
		});
		child.stderr.on("data", (chunk) => {
			if (login) stderr.write(chunk);
		});
		child.once("close", (code) => {
			clearTimeout(force);
			task.controller.signal.removeEventListener("abort", abort);
			if (login) {
				stdout.end();
				stderr.end();
			}
			if (failure || code !== 0 || task.controller.signal.aborted) {
				if (login && code !== 0 && !task.controller.signal.aborted && !failure) publish(task.view, `CLI exited with status ${code ?? "unknown"}.`);
				reject(failure ?? /* @__PURE__ */ new Error("channel_auth_process_failed"));
			} else resolve(output);
		});
		child.stdin.end(login ? "\n" : void 0);
	});
}
function authorize$1(task, raw) {
	const view = task.view;
	const text = stripVTControlCharacters(raw);
	const code = /(?:one[- ]time|device|user) code[:\s]+([A-Z0-9]{4}-[A-Z0-9]{4})\b/i.exec(text);
	if (code) view.userCode = code[1].toUpperCase();
	for (const match of text.matchAll(/https:\/\/[^\s'"<>]+/gi)) try {
		const url = new URL(match[0]);
		const allowed = view.channelId === "github" ? ["/login/device"] : ["/oauth/device", "/-/oauth/device"];
		if (url.origin === task.origin && !url.username && !url.password && !url.search && !url.hash && allowed.includes(url.pathname)) view.verificationUri = url.href;
	} catch {}
	publish(view, text);
}
function site(channelId, host) {
	try {
		const url = new URL(host);
		if ((url.protocol === "https:" || channelId === "gitlab" && url.protocol === "http:") && !url.username && !url.password && !url.search && !url.hash && url.pathname === "/" && (channelId !== "github" || url.origin === "https://github.com")) return url.origin;
	} catch {}
	throw new TypeError("invalid_channel_host");
}
function publish(view, line) {
	view.output = [view.output, line].filter(Boolean).join("\n").slice(-1024);
}
function lines(task) {
	const decoder = new StringDecoder("utf8");
	let pending = "";
	let discarded = false;
	const complete = () => {
		const text = [...stripVTControlCharacters(pending)].filter((char) => char.charCodeAt(0) >= 32 || char === "	").join("").trim();
		if (!discarded && /(?:dial tcp|connectex|connection|connect|i\/o|TLS handshake|request|context deadline).*(?:timed? out|timeout|deadline exceeded)|(?:timed? out|timeout).*(?:connect|request)/i.test(text)) task.networkTimeout = true;
		if (!discarded && text && !/token|password|authorization|secret|gh[pousr]_|github_pat_|glpat[-_]|Bearer\s|\b[\w=-]{40,}\b/i.test(text)) authorize$1(task, text.replace(/https?:\/\/[^\s'"<>]+/gi, (raw) => {
			try {
				const url = new URL(raw);
				const paths = task.view.channelId === "github" ? [
					"/login/device",
					"/login/device/code",
					"/login/oauth/access_token"
				] : [
					"/oauth/device",
					"/-/oauth/device",
					"/oauth/device/code",
					"/oauth/token"
				];
				if (url.origin === task.origin && !url.username && !url.password && paths.includes(url.pathname)) return `${url.origin}${url.pathname}`;
			} catch {}
			return "[URL omitted]";
		}));
		pending = "";
		discarded = false;
	};
	return {
		write(chunk) {
			const parts = decoder.write(chunk).split("\n");
			for (let index = 0; index < parts.length; index++) {
				if (!discarded) {
					if (pending.length + parts[index].length > 4096) {
						pending = "";
						discarded = true;
					} else pending += parts[index];
				}
				if (index < parts.length - 1) complete();
			}
		},
		end() {
			pending += decoder.end();
			complete();
		}
	};
}
// src/server/routes/channel.[id].authentication.[authenticationId].get.ts
var channel__id__authentication__authenticationId__get_default = defineHandler((event) => {
	const id = getRouterParam(event, "id");
	const authenticationId = getRouterParam(event, "authenticationId");
	if (!id || !authenticationId) throw new HTTPError({
		status: 400,
		message: "invalid_authentication"
	});
	const authentication = devops.lookup(id, authenticationId);
	if (!authentication) throw new HTTPError({
		status: 404,
		message: "channel_auth_not_found"
	});
	return authentication;
});
// src/server/routes/channel.[id].authentication.post.ts
var channel__id__authentication_post_default = defineHandler(async (event) => {
	const id = getRouterParam(event, "id");
	if (!id) throw new HTTPError({
		status: 400,
		message: "invalid_channel"
	});
	const body = await readBody(event).catch(() => void 0);
	if (body !== void 0 && body !== null && (typeof body !== "object" || Array.isArray(body) || Object.keys(body).some((key) => key !== "host") || body.host !== void 0 && typeof body.host !== "string")) throw new HTTPError({
		status: 400,
		message: "invalid_authentication"
	});
	try {
		return await devops.start(id, body?.host);
	} catch (error) {
		const message = error instanceof Error ? error.message : "";
		if (message === "channel_unsupported" || message === "invalid_channel_host") throw new HTTPError({
			status: 400,
			message
		});
		if (message === "channel_auth_in_progress") throw new HTTPError({
			status: 409,
			message
		});
		throw new HTTPError({
			status: 503,
			message: "channel_auth_unavailable"
		});
	}
});
// src/server/routes/channel.[id].configuration.put.ts
var channel__id__configuration_put_default = defineHandler(async (event) => {
	const id = getRouterParam(event, "id");
	const body = await readBody(event);
	if (!id || !body) throw new HTTPError({
		status: 400,
		message: "invalid_channel_config"
	});
	try {
		return { channel: await devops.save(id, body) };
	} catch (error) {
		const message = error instanceof Error && [
			"channel_unsupported",
			"invalid_channel_config",
			"invalid_mesh_bot_name",
			"bot_name_taken",
			"invalid_chat_config",
			"invalid_observer_criteria",
			"invalid_channel_token",
			"invalid_commit_identity",
			"invalid_channel_host",
			"invalid_expected_account",
			"channel_identity_mismatch",
			"channel_account_required",
			"channel_auth_failed",
			"channel_verification_failed"
		].includes(error.message) ? error.message : "channel_save_failed";
		throw new HTTPError({
			status: error instanceof TypeError ? 400 : message === "channel_auth_failed" ? 422 : 502,
			message
		});
	}
});
// src/server/routes/channel.[id].credential.delete.ts
var channel__id__credential_delete_default = defineHandler(async (event) => {
	const id = getRouterParam(event, "id");
	if (!id) throw new HTTPError({
		status: 400,
		message: "channel_unsupported"
	});
	try {
		await devops.cancel(id);
		return { channel: await devops.removeCredentials(id) };
	} catch (error) {
		const unsupported = error instanceof TypeError && error.message === "channel_unsupported";
		throw new HTTPError({
			status: unsupported ? 400 : 502,
			message: unsupported ? "channel_unsupported" : "channel_credentials_delete_failed"
		});
	}
});
// src/server/routes/channel.ds-bot.role.[botId].delete.ts
var channel_ds_bot_role__botId__delete_default = defineHandler(async (event) => {
	const botId = getRouterParam(event, "botId");
	if (!botId) throw new HTTPError({
		status: 400,
		message: "invalid_channel_config"
	});
	try {
		return { channel: await chat.deleteMeshBot(botId) };
	} catch (error) {
		if (error instanceof ChannelError) {
			if (error.code === "mesh_bot_changed" || error.code === "mesh_bot_main") throw new HTTPError({
				status: 409,
				message: error.code
			});
			if (error.code === "mesh_bot_unavailable") throw new HTTPError({
				status: 503,
				message: error.code
			});
		}
		throw new HTTPError({
			status: 502,
			message: "mesh_bot_delete_failed"
		});
	}
});
// src/server/routes/channel.get.ts
var channel_get_default = defineHandler(async () => channel.list());
// src/server/routes/chat.member.get.ts
var chat_member_get_default = defineHandler(async (event) => {
	const channelId = getQuery(event).channel?.trim() ?? "";
	if (!isChatChannelId(channelId) || isPrivateChatChannel(channelId)) throw new HTTPError({
		status: 400,
		message: "channel_unsupported"
	});
	return chat.listMembers(channelId);
});
// src/server/routes/chat.observer.criteria.patch.ts
var chat_observer_criteria_patch_default = defineHandler(async (event) => {
	const body = await readBody(event);
	if (!body || typeof body !== "object" || Array.isArray(body)) throw new HTTPError({
		status: 400,
		message: "invalid_observer_criteria"
	});
	try {
		return await chat.updateObserverCriteria({
			...body,
			actor: "human"
		});
	} catch (error) {
		const message = error instanceof Error && [
			"channel_unsupported",
			"invalid_observer_criteria",
			"invalid_thread_id",
			"invalid_group_target",
			"conflicting_channel_id",
			"conflicting_topic_operations"
		].includes(error.message) ? error.message : "observer_criteria_update_failed";
		throw new HTTPError({
			status: error instanceof TypeError ? 400 : 500,
			message
		});
	}
});
// src/server/routes/chat.room.[channelId].[chatId].get.ts
const MESSAGE_STATUSES = /* @__PURE__ */ new Set([
	"all",
	"buffered",
	"dismissed",
	"notified",
	"direct",
	"followed",
	"bot",
	"archived"
]);
var chat_room__channelId___chatId__get_default = defineHandler(async (event) => {
	const channelId = getRouterParam(event, "channelId")?.trim() ?? "";
	const rawChatId = getRouterParam(event, "chatId") ?? "";
	let chatId;
	try {
		chatId = decodeURIComponent(rawChatId).trim();
	} catch {
		chatId = rawChatId.trim();
	}
	if (!isChatChannelId(channelId) || isPrivateChatChannel(channelId)) throw new HTTPError({
		status: 400,
		message: "channel_unsupported"
	});
	if (!chatId) throw new HTTPError({
		status: 400,
		message: "invalid_chat_id"
	});
	const query = getQuery(event);
	const status = query.status && MESSAGE_STATUSES.has(query.status) ? query.status : "all";
	const includeDismissed = query.includeDismissed !== "false";
	return chat.getRoomDetail(channelId, chatId, {
		...query.query ? { query: query.query } : {},
		status,
		includeDismissed
	});
});
// src/server/routes/chat.room.[channelId].[chatId].observe.post.ts
var chat_room__channelId___chatId__observe_post_default = defineHandler(async (event) => {
	const channelId = getRouterParam(event, "channelId")?.trim() ?? "";
	const rawChatId = getRouterParam(event, "chatId") ?? "";
	let chatId;
	try {
		chatId = decodeURIComponent(rawChatId).trim();
	} catch {
		chatId = rawChatId.trim();
	}
	if (!isChatChannelId(channelId) || isPrivateChatChannel(channelId)) throw new HTTPError({
		status: 400,
		message: "channel_unsupported"
	});
	if (!chatId) throw new HTTPError({
		status: 400,
		message: "invalid_chat_id"
	});
	try {
		return await chat.triggerRoomObserver(channelId, chatId);
	} catch (error) {
		const message = error instanceof Error ? error.message : "observer_trigger_failed";
		throw new HTTPError({
			status: error instanceof TypeError ? 400 : 500,
			message
		});
	}
});
// src/server/routes/chat.room.get.ts
var chat_room_get_default = defineHandler(async (event) => {
	const query = getQuery(event);
	const rawChannel = query.channel?.trim();
	let channelId;
	if (rawChannel && rawChannel !== "all") {
		if (!isChatChannelId(rawChannel) || isPrivateChatChannel(rawChannel)) throw new HTTPError({
			status: 400,
			message: "channel_unsupported"
		});
		channelId = rawChannel;
	}
	const rawScope = query.scope?.trim();
	const scope = rawScope === "direct" || rawScope === "all" ? rawScope : "group";
	return chat.listRooms({
		...channelId ? { channelId } : {},
		scope,
		...query.query ? { query: query.query } : {}
	});
});
// src/service/delivery.ts
function deliveryAcknowledged(row, ack) {
	const legacyStalled = ack?.status === "stalled" && row.status === "pending" && row.deliveryState === "failed";
	return ack !== void 0 && ack.attempts === row.deliveryAttempts && (ack.status === row.status || legacyStalled) && ack.deliveryState === row.deliveryState && (ack.error ?? null) === (row.deliveryError ?? null);
}
async function channelOf(row) {
	const [thread, trigger] = await Promise.all([row.threadId ? db.thread.findById(row.threadId) : void 0, row.triggerId ? db.trigger.findById(row.triggerId) : void 0]);
	return thread?.channelId ?? trigger?.channelId;
}
async function listRecent(limit = 100) {
	const rows = await db.inbox.listRecent(limit);
	const blocked = rows.filter((row) => isBlockedDelivery(row));
	const acks = await db.deliveryAck.list(blocked.map((row) => row.id));
	return rows.map((row) => ({
		...row,
		deliveryAcknowledged: isBlockedDelivery(row) && deliveryAcknowledged(row, acks.get(row.id))
	}));
}
const delivery = defineService({
	listRecent,
	async acknowledge(ids) {
		const now = (/* @__PURE__ */ new Date()).toISOString();
		let acknowledged = 0;
		for (const id of new Set(ids.map((value) => value.trim()).filter(Boolean))) {
			const row = await db.inbox.findById(id);
			if (!row || !isBlockedDelivery(row)) continue;
			const channelId = await channelOf(row);
			if (!channelId) continue;
			await db.deliveryAck.mark(channelId, id, {
				attempts: row.deliveryAttempts,
				status: row.status,
				deliveryState: row.deliveryState,
				error: row.deliveryError ?? null,
				at: now
			});
			acknowledged++;
		}
		return acknowledged;
	}
});
// src/server/routes/delivery.ack.post.ts
var delivery_ack_post_default = defineHandler(async (event) => {
	const body = await readBody(event);
	if (!body || typeof body !== "object" || Array.isArray(body) || !Array.isArray(body.ids) || body.ids.length === 0 || body.ids.some((id) => typeof id !== "string" || !id.trim())) throw new HTTPError({
		status: 400,
		message: "invalid_delivery_ids"
	});
	return { acknowledged: await delivery.acknowledge(body.ids) };
});
// src/server/routes/delivery.get.ts
var delivery_get_default = defineHandler(async () => delivery.listRecent());
// src/server/routes/edge.get.ts
var edge_get_default = defineHandler(async () => {
	const [runningWorkers, queuedWorkers, links, openTickets] = await Promise.all([
		db.worker.listRunning(),
		db.worker.listQueued(),
		db.ticketLink.listAll(),
		db.ticket.listOpen()
	]);
	const activeWorkers = [...new Map([...queuedWorkers, ...runningWorkers].map((worker) => [worker.id, worker])).values()];
	const runningTicketIds = new Set(runningWorkers.map((worker) => worker.ticketId));
	const ticketMap = new Map(openTickets.map((ticket) => [ticket.id, ticket]));
	for (const ticket of await Promise.all([...new Set(activeWorkers.map((worker) => worker.ticketId))].filter((id) => !ticketMap.has(id)).map((id) => db.ticket.findById(id)))) if (ticket) ticketMap.set(ticket.id, ticket);
	return [
		...[...new Set([...ticketMap.values()].map((ticket) => ticket.projectId))].map((projectId) => ({
			source: "orchestrator",
			target: `manager:${projectId}`,
			kind: "flow"
		})),
		...[...ticketMap.values()].map((ticket) => ({
			source: `manager:${ticket.projectId}`,
			target: `ticket:${ticket.id}`,
			kind: "flow"
		})),
		...activeWorkers.filter((worker) => runningTicketIds.has(worker.ticketId) || ticketMap.has(worker.ticketId)).map((worker) => ({
			source: `ticket:${worker.ticketId}`,
			target: `worker:${worker.id}`,
			kind: "flow"
		})),
		...links.map((link) => ({
			source: `ticket:${link.ticketId}`,
			target: `ticket:${link.relatedId}`,
			kind: link.kind === "depends" ? "dependency" : "association"
		}))
	];
});
// src/server/routes/group.get.ts
var group_get_default = defineHandler(async () => {
	const [supervisors, scopes, runningWorkers, queuedWorkers, openTickets] = await Promise.all([
		db.supervisor.listActive(),
		db.supervisorTicket.listAll(),
		db.worker.listRunning(),
		db.worker.listQueued(),
		db.ticket.listOpen()
	]);
	const activeWorkers = [...new Map([...queuedWorkers, ...runningWorkers].map((worker) => [worker.id, worker])).values()];
	const runningTicketIds = new Set(runningWorkers.map((worker) => worker.ticketId));
	const ticketMap = new Map(openTickets.map((ticket) => [ticket.id, ticket]));
	for (const ticket of await Promise.all([...new Set(activeWorkers.map((worker) => worker.ticketId))].filter((id) => !ticketMap.has(id)).map((id) => db.ticket.findById(id)))) if (ticket) ticketMap.set(ticket.id, ticket);
	const current = [...ticketMap.values()].filter((ticket) => ![
		"closed",
		"done",
		"completed",
		"cancelled"
	].includes(ticket.status) || runningTicketIds.has(ticket.id));
	return supervisors.map((supervisor) => ({
		id: `supervisor:${supervisor.id}`,
		label: supervisor.title,
		sessionId: supervisor.sessionId,
		nodeIds: [...new Set(scopes.filter((scope) => scope.supervisorId === supervisor.id).flatMap((scope) => {
			const ticket = current.find((item) => item.id === scope.ticketId);
			return ticket ? [`manager:${ticket.projectId}`] : [];
		}))]
	})).filter((group) => group.nodeIds.length);
});
// src/server/routes/message.get.ts
var message_get_default = defineHandler(async () => db.inbox.listRecent());
// src/server/routes/node.get.ts
var node_get_default = defineHandler(async () => {
	const [projects, runningWorkers, queuedWorkers, openTickets, channelCatalog] = await Promise.all([
		db.project.listAll(),
		db.worker.listRunning(),
		db.worker.listQueued(),
		db.ticket.listOpen(),
		channel.list()
	]);
	async function activity(id, role, projectId) {
		if (!id) return {
			sessionId: null,
			status: "not_created"
		};
		const identity = await session.resolve(id);
		if (identity?.role !== role || role === "manager" && identity.projectId !== projectId) return {
			sessionId: null,
			status: "not_created"
		};
		const state = await session.activity(id);
		return {
			sessionId: id,
			status: state.running ? "running" : state.background ? "background" : state.queued ? "queued" : "idle"
		};
	}
	const orchestrator = await activity(await session.findOrchestrator(), "orchestrator");
	const managerBindings = await Promise.all(projects.map(async (item) => ({
		id: item.id,
		...await activity(item.orchestratorSessionId ?? null, "manager", item.id)
	})));
	const managerSessions = new Map(managerBindings.map((item) => [item.id, item]));
	const activeWorkers = [...new Map([...queuedWorkers, ...runningWorkers].map((worker) => [worker.id, worker])).values()];
	const runningTicketIds = new Set(runningWorkers.map((worker) => worker.ticketId));
	const ticketMap = new Map(openTickets.map((ticket) => [ticket.id, ticket]));
	for (const ticket of await Promise.all([...new Set(activeWorkers.map((worker) => worker.ticketId))].filter((id) => !ticketMap.has(id)).map((id) => db.ticket.findById(id)))) if (ticket) ticketMap.set(ticket.id, ticket);
	const currentTickets = [...ticketMap.values()].filter((ticket) => ![
		"closed",
		"done",
		"completed",
		"cancelled"
	].includes(ticket.status) || runningTicketIds.has(ticket.id));
	const currentTicketIds = new Set(currentTickets.map((ticket) => ticket.id));
	const currentWorkers = activeWorkers.filter((worker) => currentTicketIds.has(worker.ticketId) && (worker.status === "running" || ![
		"closed",
		"done",
		"completed",
		"cancelled"
	].includes(ticketMap.get(worker.ticketId).status)));
	const currentProjects = projects.filter((item) => [
		"running",
		"background",
		"queued"
	].includes(managerSessions.get(item.id).status) || currentTickets.some((ticket) => ticket.projectId === item.id));
	const hasRuntime = currentTickets.length > 0 || currentProjects.length > 0 || [
		"running",
		"background",
		"queued"
	].includes(orchestrator.status);
	const channels = channelCatalog.filter((item) => item.configured && item.supported && currentTickets.some((ticket) => ticket.channelId === item.id));
	return [
		...channels.length ? [{
			id: "channel",
			kind: "channel",
			label: channels.map((item) => item.name).join(" · "),
			status: "configured",
			projectId: null,
			ticketId: null,
			sessionId: null
		}] : [],
		...hasRuntime ? [{
			id: "orchestrator",
			kind: "orchestrator",
			label: orchestrator.sessionId ?? "",
			status: orchestrator.status,
			projectId: null,
			ticketId: null,
			sessionId: orchestrator.sessionId
		}] : [],
		...currentProjects.map((item) => ({
			id: `manager:${item.id}`,
			kind: "manager",
			label: item.name,
			status: managerSessions.get(item.id).status,
			projectId: item.id,
			ticketId: null,
			sessionId: managerSessions.get(item.id).sessionId
		})),
		...await Promise.all(currentTickets.map(async (ticket) => {
			const [workers, inbox] = await Promise.all([db.worker.listByTicket(ticket.id), db.inbox.listByTicket(ticket.id)]);
			const state = deriveTicketState({
				ticket,
				latestWorker: latestWorker(workers) ?? null,
				pendingAsk: inbox.some((message) => message.kind === "ask" && message.status === "pending")
			});
			return {
				id: `ticket:${ticket.id}`,
				kind: "ticket",
				label: ticket.title,
				status: ticket.paused ? "paused" : state.stage,
				projectId: ticket.projectId,
				ticketId: ticket.id,
				sessionId: null
			};
		})),
		...currentWorkers.map((worker) => ({
			id: `worker:${worker.id}`,
			kind: "worker",
			label: worker.title,
			status: worker.status,
			projectId: ticketMap.get(worker.ticketId).projectId,
			ticketId: worker.ticketId,
			sessionId: worker.status === "running" ? worker.id : null
		}))
	];
});
// src/server/routes/pending.get.ts
var pending_get_default = defineHandler(async () => {
	const [pending, openTickets] = await Promise.all([db.inbox.listPending("user"), db.ticket.listOpen()]);
	const visible = pending.filter((message) => !message.ticketId || openTickets.some((ticket) => ticket.id === message.ticketId));
	return Promise.all(visible.map(async (message) => {
		if (message.kind !== "ask") return message;
		const approval = await lookupTicketApproval(message.id);
		return approval ? {
			...message,
			approval
		} : message;
	}));
});
// src/server/routes/project.[id].patch.ts
var project__id__patch_default = defineHandler(async (event) => {
	const id = getRouterParam(event, "id", { decode: true });
	const body = await readBody(event);
	if (!id?.trim() || !body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).some((key) => key !== "enabled") || typeof body.enabled !== "boolean") throw new HTTPError({
		status: 400,
		message: "invalid_enabled"
	});
	const current = await db.project.findById(id);
	if (!current) throw new HTTPError({
		status: 404,
		message: "not_found"
	});
	if (body.enabled && !current.remoteUrl?.trim()) throw new HTTPError({
		status: 409,
		message: "repository_identity_unverified"
	});
	const project = await db.project.setEnabled(id, body.enabled, (/* @__PURE__ */ new Date()).toISOString());
	if (!project) throw new HTTPError({
		status: 409,
		message: "project_unavailable"
	});
	return project;
});
// src/server/routes/project.[id].session.put.ts
var project__id__session_put_default = defineHandler(async (event) => {
	const id = getRouterParam(event, "id", { decode: true });
	if (!id?.trim()) throw new HTTPError({
		status: 400,
		message: "project_id_required"
	});
	try {
		return { sessionId: await session.create("manager", { projectId: id }) };
	} catch (error) {
		const message = error instanceof Error ? error.message : "session_open_failed";
		throw new HTTPError({
			status: message === "project_not_found" ? 404 : message === "session_binding_conflict" ? 409 : message === "runtime_stopping" ? 503 : 502,
			message
		});
	}
});
// src/service/worktree.ts
const execute = promisify(execFile);
const createQueues = /* @__PURE__ */ new Map();
const TRANSIENT_MAX_ATTEMPTS = 3;
const TRANSIENT_BACKOFF_MS = [150, 400];
const TRANSIENT_ERROR_CODES = /* @__PURE__ */ new Set([
	"EPERM",
	"EBUSY",
	"EACCES",
	"EMFILE",
	"ENFILE",
	"EAGAIN"
]);
const TRANSIENT_ERROR_PATTERNS = [
	/permission denied/i,
	/cannot lock ref/i,
	/sharing violation/i,
	/used by another process/i,
	/access is denied/i,
	/resource temporarily unavailable/i,
	/unable to create .*\.lock/i,
	/\b(?:eperm|ebusy|eacces)\b/i
];
let controller$1 = new AbortController();
const worktree = defineService({
	start() {
		if (singlet.busy() || createQueues.size) throw new Error("worktree_busy");
		controller$1 = new AbortController();
		return async () => {
			controller$1.abort(/* @__PURE__ */ new Error("worktree_stopped"));
			while (singlet.busy() || createQueues.size) await Promise.allSettled([singlet.drain(), ...createQueues.values()]);
		};
	},
	peek: singlet((directory) => `worktree:peek:${resolve(directory)}`, async (directory) => {
		const root = await realpath(directory);
		let gitEntry;
		try {
			gitEntry = await lstat(join(root, ".git"));
		} catch (error) {
			if (error instanceof Error && "code" in error && error.code === "ENOENT") return null;
			throw error;
		}
		if (gitEntry.isDirectory()) {
			const parsed = await readOriginFromConfig(join(root, ".git", "config"));
			if (parsed !== void 0) return {
				directory: root,
				remoteUrl: parsed
			};
		}
		let gitRoot;
		try {
			gitRoot = await git(root, ["rev-parse", "--show-toplevel"]);
		} catch (error) {
			if (error instanceof Error && "code" in error && error.code === 128 && "stderr" in error && typeof error.stderr === "string" && error.stderr.includes("not a git repository")) return null;
			throw error;
		}
		if (!samePath$1(gitRoot, root)) return null;
		return {
			directory: root,
			remoteUrl: (await git(root, ["remote"])).split(String.fromCharCode(10)).includes("origin") ? await git(root, [
				"config",
				"--get",
				"remote.origin.url"
			]) : null
		};
	}),
	clone: singlet((remoteUrl, target) => `worktree:clone:${process.platform === "win32" ? resolve(target).toLowerCase() : resolve(target)}:${remoteUrl}`, async (remoteUrl, target, gitlabHost, signal) => {
		signal?.throwIfAborted();
		const repository = parseRepositoryRemote(remoteUrl, gitlabHost);
		const result = await (async () => {
			if (!isAbsolute(target)) throw new Error("invalid_repository_path");
			const existing = await existingRepository(target, repository.webUrl, gitlabHost);
			if (existing) return existing;
			await mkdir(dirname(target), { recursive: true });
			if (!samePath$1(await realpath(dirname(target)), dirname(target))) throw new Error("repository_path_conflict");
			const temporary = await mkdtemp(join(dirname(target), ".supermesh-clone-"));
			try {
				await git(temporary, [
					"-c",
					"http.followRedirects=false",
					"-c",
					"protocol.file.allow=never",
					"clone",
					"--",
					repository.remoteUrl,
					temporary
				], signal, 12e4);
				const facts = await worktree.peek(temporary);
				if (!facts?.remoteUrl || parseRepositoryRemote(facts.remoteUrl, gitlabHost).webUrl !== repository.webUrl) throw new Error("repository_remote_mismatch");
				signal?.throwIfAborted();
				controller$1.signal.throwIfAborted();
				const raced = await existingRepository(target, repository.webUrl, gitlabHost);
				if (raced) return raced;
				await rename(temporary, target);
				return {
					directory: await realpath(target),
					remoteUrl: repository.remoteUrl
				};
			} finally {
				await rm(temporary, {
					recursive: true,
					force: true
				});
			}
		})();
		if (parseRepositoryRemote(result.remoteUrl, gitlabHost).webUrl !== repository.webUrl) throw new Error("repository_path_conflict");
		return result;
	}),
	async create(agent, branch) {
		const ctx = getServerContext(server);
		if (!ctx.worktrees) throw new Error("worktrees_unavailable");
		return serializeCreate(await repositoryKey(agent), async () => {
			controller$1.signal.throwIfAborted();
			const context = await repositoryContext(agent);
			let conflict;
			for (let suffix = 1; suffix <= 5; suffix++) {
				const name = suffix === 1 ? branch : `${branch}-${suffix}`;
				const branchExistedBefore = context.repoRoot ? await refExists(context.repoRoot, name) : false;
				const defaultPath = context.repoRoot ? join(context.repoRoot, ".agents", "worktrees", ...name.split("/")) : void 0;
				const defaultPathExistedBefore = defaultPath ? await pathExists(defaultPath) : false;
				const worktreeEntriesBefore = context.gitCommonDir ? await snapshotWorktreeAdmins(join(context.gitCommonDir, "worktrees")) : {
					known: false,
					entries: /* @__PURE__ */ new Set()
				};
				for (let attempt = 1; attempt <= TRANSIENT_MAX_ATTEMPTS; attempt++) {
					controller$1.signal.throwIfAborted();
					try {
						const created = await ctx.worktrees.create(agent, {
							name,
							from: "HEAD"
						}, controller$1.signal);
						return {
							branch: created.branch,
							worktree: created.path,
							baseCommit: created.baseCommit,
							repositoryRoot: created.repositoryRoot
						};
					} catch (error) {
						if (controller$1.signal.aborted) throw createFailure(name, error, attempt, context.repoRoot);
						if (isTransientCreateError(error)) {
							if (attempt < TRANSIENT_MAX_ATTEMPTS) await delay(TRANSIENT_BACKOFF_MS[attempt - 1] ?? TRANSIENT_BACKOFF_MS.at(-1), controller$1.signal);
							await cleanupFailedAttempt({
								repoRoot: context.repoRoot,
								gitCommonDir: context.gitCommonDir,
								branch: name,
								error,
								branchExistedBefore,
								defaultPath,
								defaultPathExistedBefore,
								worktreeEntriesBefore
							});
							if (attempt < TRANSIENT_MAX_ATTEMPTS) continue;
							throw createFailure(name, error, attempt, context.repoRoot);
						}
						if (isAlreadyExistsError(error)) {
							conflict = error;
							break;
						}
						throw createFailure(name, error, attempt, context.repoRoot);
					}
				}
			}
			throw createFailure(branch, conflict ?? /* @__PURE__ */ new Error("worktree_branch_conflict"), 1, context.repoRoot);
		});
	},
	async waitForCleanup(id) {
		const { worktrees } = getServerContext(server);
		const cleanup = await worktrees.cleanupOf(id, null);
		if (cleanup?.status === "scheduled") await worktrees.cleanupOf(id, cleanup.revision);
	},
	async resume(agent, directory, target, branch, switchBranch = false) {
		const ctx = getServerContext(server);
		const root = await realpath(directory);
		const pool = join(root, ".agents", "worktrees");
		if (!isInside(pool, target)) throw new Error("worktree_path_conflict");
		await serializeCreate(await repositoryKey(agent), async () => {
			if (!await pathExists(target)) {
				const baseCommit = await git(root, [
					"rev-parse",
					"--verify",
					"--end-of-options",
					`refs/heads/${branch}^{commit}`
				]);
				await ctx.worktrees.restore(agent, {
					path: target,
					branch,
					baseCommit,
					repositoryRoot: root
				}, controller$1.signal);
			}
			await worktree.verify(root, target, branch).catch(async (error) => {
				if (!switchBranch || error.message !== "worktree_branch_conflict" || !await worktree.adopt(root, target, branch)) throw error;
				await worktree.verify(root, target, branch);
			});
			const current = ctx.workingDirectory.get(agent.session);
			if (samePath$1(current, target)) return;
			if (!samePath$1(current, root)) throw new Error("worker_directory_conflict");
			const entered = await ctx.worktrees.enter(agent, { name: relative(pool, target).replaceAll("\\", "/") }, controller$1.signal);
			if (!samePath$1(entered.path, target) || entered.branch !== branch) throw new Error("worktree_entry_conflict");
		});
	},
	verify: singlet((_directory, target) => `worktree:verify:${resolve(target)}`, async (directory, target, branch) => {
		const root = await realpath(directory);
		const actual = await realpath(target);
		if (samePath$1(root, actual) || !samePath$1(target, actual)) throw new Error("worktree_path_conflict");
		const registered = (await git(root, [
			"worktree",
			"list",
			"--porcelain",
			"-z"
		])).split("\0\0").map((entry) => entry.split("\0")).find((fields) => fields.some((field) => field.startsWith("worktree ") && samePath$1(field.slice(9), actual)));
		if (!registered || registered.some((field) => field === "locked" || field.startsWith("locked "))) throw new Error("worktree_registration_conflict");
		if (!samePath$1(resolve(root, await git(root, ["rev-parse", "--git-common-dir"])), resolve(actual, await git(actual, ["rev-parse", "--git-common-dir"])))) throw new Error("worktree_registration_conflict");
		if (await git(actual, ["branch", "--show-current"]) !== branch) throw new Error("worktree_branch_conflict");
	}),
	/**
	* 记录的工作树/分支对不上时，先在旧 checkout 上切到记录的分支。
	* 复用旧树比新建一棵更安全：既不丢已推/未推的提交，也不会让 .agents/worktrees 越积越多。
	*/
	adopt: singlet((_directory, target) => `worktree:adopt:${resolve(target)}`, async (directory, target, branch) => {
		const root = await worktreeRoot(directory);
		const actual = await realpath(target).catch(() => "");
		if (!root || !actual || samePath$1(root, actual) || !isInside(join(root, ".agents", "worktrees"), actual) || !await worktreeEntry(root, actual)) return false;
		try {
			if (await git(actual, ["branch", "--show-current"]) !== branch) {
				if (await refExists(root, branch)) await git(actual, ["switch", branch]);
				else await git(actual, [
					"switch",
					"-c",
					branch
				]);
			}
			return await git(actual, ["branch", "--show-current"]) === branch;
		} catch {
			return false;
		}
	}),
	/**
	* 回收一张已结束票的工作树：只承认 .agents/worktrees/ 下、本仓库登记过的路径。
	* 结单即视为任务完成，删除时不再检查未提交改动或未推送提交；被锁定的工作树仍然不动。
	*/
	reclaim: singlet((_directory, target) => `worktree:reclaim:${resolve(target)}`, async (directory, target) => {
		const root = await worktreeRoot(directory);
		const actual = resolve(target);
		const entry = root && !samePath$1(root, actual) && isInside(join(root, ".agents", "worktrees"), actual) ? await worktreeEntry(root, actual) : void 0;
		if (!entry || entry.some((field) => field === "locked" || field.startsWith("locked "))) return {
			path: null,
			missing: !await pathExists(actual)
		};
		await git(root, [
			"worktree",
			"remove",
			"--force",
			actual
		]).catch(async () => {
			await rm(actual, {
				recursive: true,
				force: true,
				maxRetries: 3,
				retryDelay: 50
			}).catch(() => void 0);
		});
		await git(root, ["worktree", "prune"]).catch(() => void 0);
		return {
			path: await pathExists(actual) ? null : actual,
			missing: false
		};
	})
});
async function worktreeRoot(directory) {
	return git(directory, ["rev-parse", "--show-toplevel"]).then((value) => realpath(value)).catch(() => "");
}
async function worktreeEntry(root, target) {
	return (await git(root, [
		"worktree",
		"list",
		"--porcelain",
		"-z"
	])).split("\0\0").map((entry) => entry.split("\0")).find((fields) => fields.some((field) => field.startsWith("worktree ") && samePath$1(field.slice(9), target)));
}
function createFailure(branch, error, attempts = 1, repoRoot) {
	const details = extractErrorDetails(error);
	const suffix = attempts > 1 ? ` (after ${attempts} attempts)` : "";
	const parts = [details.message];
	if (details.argv) parts.push(`argv=${details.argv}`);
	const reportedPath = extractFailedCheckoutPath(branch, error);
	parts.push(`request=${JSON.stringify({
		name: branch,
		from: "HEAD",
		cwd: repoRoot ?? null,
		path: reportedPath ?? null
	})}`);
	if (details.stderr && !details.message.includes(details.stderr)) parts.push(`stderr=${details.stderr}`);
	return new Error(`worktree.create(${branch}, from HEAD) failed${suffix}: ${parts.join(" | ")}`, { cause: error });
}
function extractErrorDetails(error) {
	const visited = /* @__PURE__ */ new Set();
	const messages = [];
	const stderrs = [];
	const codes = [];
	let argv;
	let current = error;
	while (current !== void 0 && current !== null && !visited.has(current)) {
		visited.add(current);
		if (current instanceof Error) {
			const errorMessage = current.message;
			if (errorMessage && !messages.some((existing) => existing.includes(errorMessage))) messages.push(errorMessage);
			const record = current;
			if (typeof record.code === "string") codes.push(record.code);
			if (!argv) {
				if (Array.isArray(record.argv) && record.argv.every((item) => typeof item === "string")) argv = JSON.stringify(record.argv);
				else if (Array.isArray(record.spawnargs) && record.spawnargs.every((item) => typeof item === "string")) argv = JSON.stringify(record.spawnargs);
				else if (typeof record.cmd === "string" && record.cmd.trim()) argv = record.cmd.trim();
			}
			const stderr = typeof record.stderr === "string" ? record.stderr.trim() : record.stderr instanceof Uint8Array ? new TextDecoder().decode(record.stderr).trim() : "";
			if (stderr && !stderrs.some((existing) => existing.includes(stderr))) stderrs.push(stderr);
			current = current.cause;
		} else {
			const text = String(current);
			if (text && !messages.some((existing) => existing.includes(text))) messages.push(text);
			break;
		}
	}
	return {
		message: messages.join("; ") || String(error),
		argv,
		stderr: stderrs.join("\n") || void 0,
		codes
	};
}
function isAlreadyExistsError(error) {
	return error instanceof Error && error.message.includes("already exists");
}
function isTransientCreateError(error) {
	if (error instanceof Error && error.name === "AbortError") return false;
	const details = extractErrorDetails(error);
	if (details.codes.some((code) => TRANSIENT_ERROR_CODES.has(code))) return true;
	const combined = [details.message, details.stderr ?? ""].join("\n");
	return TRANSIENT_ERROR_PATTERNS.some((pattern) => pattern.test(combined));
}
function serializeCreate(key, fn) {
	const run = (createQueues.get(key) ?? Promise.resolve()).then(fn, fn);
	const tail = run.then(() => void 0, () => void 0);
	createQueues.set(key, tail);
	tail.finally(() => {
		if (createQueues.get(key) === tail) createQueues.delete(key);
	});
	return run;
}
async function repositoryContext(agent) {
	const cwd = agent.session.header.cwd;
	if (!cwd) return {};
	return {
		repoRoot: await git(cwd, ["rev-parse", "--show-toplevel"]).then((value) => realpath(value).catch(() => resolve(value))).catch(() => void 0),
		gitCommonDir: await git(cwd, ["rev-parse", "--git-common-dir"]).then((value) => resolve(cwd, value)).then((value) => realpath(value).catch(() => value)).catch(() => void 0)
	};
}
async function repositoryKey(agent) {
	const cwd = agent.session.header.cwd;
	if (!cwd) return "default";
	const common = await git(cwd, ["rev-parse", "--git-common-dir"]).then((value) => resolve(cwd, value)).then((value) => realpath(value).catch(() => value)).catch(() => realpath(cwd).catch(() => resolve(cwd)));
	return process.platform === "win32" ? common.toLowerCase() : common;
}
async function refExists(repoRoot, branch) {
	try {
		await git(repoRoot, [
			"show-ref",
			"--verify",
			"--quiet",
			`refs/heads/${branch}`
		]);
		return true;
	} catch {
		return false;
	}
}
async function pathExists(target) {
	try {
		await lstat(target);
		return true;
	} catch {
		return false;
	}
}
function isInside(root, candidate) {
	const base = process.platform === "win32" ? resolve(root).toLowerCase() : resolve(root);
	const target = process.platform === "win32" ? resolve(candidate).toLowerCase() : resolve(candidate);
	const rel = relative(base, target);
	return rel.length > 0 && !rel.startsWith("..") && !isAbsolute(rel);
}
function extractFailedCheckoutPath(branch, error) {
	if (!(error instanceof Error)) return void 0;
	const prefix = `Could not finish worktree ${branch} at `;
	const start = error.message.indexOf(prefix);
	if (start < 0) return void 0;
	const rest = error.message.slice(start + prefix.length);
	const end = rest.indexOf(". Any created checkout and branch are retained.");
	if (end <= 0) return void 0;
	return rest.slice(0, end);
}
async function snapshotWorktreeAdmins(directory) {
	try {
		return {
			known: true,
			entries: new Set(await readdir(directory))
		};
	} catch (error) {
		if (error instanceof Error && "code" in error && error.code === "ENOENT") return {
			known: true,
			entries: /* @__PURE__ */ new Set()
		};
		return {
			known: false,
			entries: /* @__PURE__ */ new Set()
		};
	}
}
async function cleanupFailedAttempt(options) {
	const { repoRoot, gitCommonDir, branch, error, branchExistedBefore, defaultPath, defaultPathExistedBefore, worktreeEntriesBefore } = options;
	if (gitCommonDir) {
		const lockPath = `${join(gitCommonDir, "refs", "heads", ...branch.split("/"))}.lock`;
		await rm(lockPath, {
			force: true,
			maxRetries: 3,
			retryDelay: 50
		}).catch(() => void 0);
	}
	const checkoutPath = extractFailedCheckoutPath(branch, error) ?? (!defaultPathExistedBefore ? defaultPath : void 0);
	if (repoRoot && checkoutPath && isInside(repoRoot, checkoutPath) && !samePath$1(repoRoot, checkoutPath)) await rm(checkoutPath, {
		recursive: true,
		force: true,
		maxRetries: 3,
		retryDelay: 50
	}).catch(() => void 0);
	if (gitCommonDir) {
		const worktreesDir = join(gitCommonDir, "worktrees");
		const expectedAdmin = checkoutPath ? basename(checkoutPath) : void 0;
		const entries = await snapshotWorktreeAdmins(worktreesDir);
		for (const entry of entries.entries) {
			const entryDir = join(worktreesDir, entry);
			const gitdirRaw = await readFile(join(entryDir, "gitdir"), "utf8").then((text) => text.trim()).catch(() => "");
			const gitdirTarget = gitdirRaw ? resolve(entryDir, gitdirRaw) : void 0;
			const matchesCheckout = Boolean(checkoutPath && gitdirTarget && (samePath$1(gitdirTarget, join(checkoutPath, ".git")) || samePath$1(dirname(gitdirTarget), checkoutPath)));
			const headRaw = !branchExistedBefore ? await readFile(join(entryDir, "HEAD"), "utf8").then((text) => text.trim()).catch(() => "") : "";
			const matchesOrphanBranch = !branchExistedBefore && headRaw === `ref: refs/heads/${branch}` && (!gitdirTarget || !await pathExists(gitdirTarget));
			const createdByThisAttempt = worktreeEntriesBefore.known && !worktreeEntriesBefore.entries.has(entry) && entry === expectedAdmin;
			if (matchesCheckout || matchesOrphanBranch || createdByThisAttempt) await rm(entryDir, {
				recursive: true,
				force: true,
				maxRetries: 3,
				retryDelay: 50
			}).catch(() => void 0);
		}
	}
	if (repoRoot && !branchExistedBefore && await refExists(repoRoot, branch)) await git(repoRoot, [
		"update-ref",
		"-d",
		`refs/heads/${branch}`
	]).catch(() => void 0);
}
async function delay(ms, signal) {
	signal.throwIfAborted();
	await new Promise((resolveDelay, rejectDelay) => {
		let timer;
		const onAbort = () => {
			clearTimeout(timer);
			rejectDelay(signal.reason instanceof Error ? signal.reason : /* @__PURE__ */ new Error("aborted"));
		};
		timer = setTimeout(() => {
			signal.removeEventListener("abort", onAbort);
			resolveDelay();
		}, ms);
		signal.addEventListener("abort", onAbort, { once: true });
	});
}
async function existingRepository(target, webUrl, gitlabHost) {
	try {
		const entry = await lstat(target);
		if (!entry.isDirectory() || entry.isSymbolicLink() || !samePath$1(target, await realpath(target))) throw new Error("repository_path_conflict");
	} catch (error) {
		if (error instanceof Error && "code" in error && error.code === "ENOENT") return null;
		throw error;
	}
	const facts = await worktree.peek(target);
	if (!facts?.remoteUrl) throw new Error("repository_path_conflict");
	let remote;
	try {
		remote = parseRepositoryRemote(facts.remoteUrl, gitlabHost);
	} catch {
		throw new Error("repository_path_conflict");
	}
	if (remote.webUrl !== webUrl) throw new Error("repository_path_conflict");
	return {
		directory: facts.directory,
		remoteUrl: remote.remoteUrl
	};
}
async function git(cwd, args, signal, timeout = 15e3) {
	const operationSignal = signal ? AbortSignal.any([controller$1.signal, signal]) : controller$1.signal;
	operationSignal.throwIfAborted();
	return (await execute("git", args, {
		cwd,
		signal: operationSignal,
		timeout,
		maxBuffer: 4194304,
		windowsHide: true,
		env: {
			...process.env,
			LC_ALL: "C",
			GIT_TERMINAL_PROMPT: "0",
			GCM_INTERACTIVE: "never",
			GIT_SSH_COMMAND: "ssh -oBatchMode=yes -oStrictHostKeyChecking=yes -oConnectTimeout=15"
		}
	})).stdout.trim();
}
function samePath$1(left, right) {
	return process.platform === "win32" ? resolve(left).toLowerCase() === resolve(right).toLowerCase() : resolve(left) === resolve(right);
}
async function readOriginFromConfig(configPath) {
	let text;
	try {
		text = await readFile(configPath, "utf8");
	} catch {
		return;
	}
	let inOrigin = false;
	let originUrl = null;
	for (const raw of text.split(/\r?\n/)) {
		const line = raw.trim();
		if (!line || line.startsWith("#") || line.startsWith(";")) continue;
		if (line.startsWith("[")) {
			const lower = line.toLowerCase();
			if (lower.startsWith("[include") || lower.startsWith("[url ")) return void 0;
			inOrigin = /^\[remote\s+"origin"\]$/i.test(line);
			continue;
		}
		if (!inOrigin) continue;
		const eq = line.indexOf("=");
		if (eq > 0 && line.slice(0, eq).trim().toLowerCase() === "url") {
			const value = line.slice(eq + 1).trim();
			if (value) originUrl = value.startsWith("\"") && value.endsWith("\"") ? value.slice(1, -1) : value;
		}
	}
	return originUrl;
}
// src/service/project.ts
let syncing;
let controller = new AbortController();
let stopped$1 = false;
const repositories = /* @__PURE__ */ new Map();
const factsCache = /* @__PURE__ */ new Map();
const FACTS_TTL_MS = 3e4;
const COLLECTION_STATE = "collection_status";
const project = defineService({
	start() {
		if (repositories.size || syncing) throw new Error("project_busy");
		controller = new AbortController();
		stopped$1 = false;
		factsCache.clear();
		return async () => {
			stopped$1 = true;
			factsCache.clear();
			controller.abort(/* @__PURE__ */ new Error("project_stopped"));
			await Promise.allSettled([...repositories.values(), ...syncing ? [syncing] : []]);
		};
	},
	async list() {
		const [rows, gitlabHost, statuses] = await Promise.all([
			db.project.listAll(),
			gitlabChannelHost(),
			db.sourceState.listBySuffix(COLLECTION_STATE)
		]);
		const collection = new Map(statuses.map((row) => [row.name.slice(0, row.name.length - 17 - 1), collectionStatus(row.value)]));
		const workspaces = getServerContext(server).workspaceRegistry.list();
		return Promise.all(rows.map(async (current) => {
			const workspace = workspaces.find((workspace) => workspace.id === current.workspaceId);
			const facts = workspace && await workspace.status() === "ok" ? await repositoryFacts(workspace.path, gitlabHost) : null;
			return {
				...current,
				available: Boolean(facts?.remoteUrl && samePath(facts.directory, current.directory)),
				collection: collection.get(current.id) ?? null
			};
		}));
	},
	addRepository(remoteUrl, name, signal) {
		return addRepository(remoteUrl, name, signal);
	},
	sync() {
		if (stopped$1) return Promise.reject(/* @__PURE__ */ new Error("project_stopped"));
		return queueSync();
	}
});
async function addRepository(remoteUrl, name, requestSignal) {
	if (stopped$1) throw new Error("project_stopped");
	const signal = requestSignal ? AbortSignal.any([controller.signal, requestSignal]) : controller.signal;
	const gitlabHost = await gitlabChannelHost();
	const remote = parseGitRemote(remoteUrl, gitlabHost);
	const platform = remote.host === "github.com" ? "github" : remote.host;
	if (name !== void 0 && (typeof name !== "string" || !name.trim() || name.trim().length > 200 || [...name].some((character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127))) throw new Error("invalid_workspace_name");
	const active = repositories.get(remote.webUrl);
	if (active) return active;
	const task = (async () => {
		signal?.throwIfAborted();
		const registry = getServerContext(server).workspaceRegistry;
		let directory;
		for (const workspace of registry.list()) {
			if (await workspace.status() !== "ok") continue;
			const facts = await repositoryFacts(workspace.path, gitlabHost);
			if (facts?.remoteUrl === remote.webUrl) {
				directory = facts.directory;
				break;
			}
		}
		if (!directory) {
			const target = join(DSH_PLUGIN_HOME, "repositories", platform, remote.host.replace(":", "_"), remote.owner, remote.name);
			try {
				directory = (await worktree.clone(remote.remoteUrl, resolve(target), gitlabHost, signal)).directory;
			} catch (error) {
				if (signal?.aborted || error instanceof Error && error.name === "AbortError") throw new Error("repository_clone_cancelled");
				if (error instanceof Error && [
					"repository_path_conflict",
					"repository_remote_mismatch",
					"worktree_stopped"
				].includes(error.message)) throw error;
				if (error instanceof Error && "killed" in error && error.killed) throw new Error("repository_clone_timeout");
				throw new Error("repository_clone_failed");
			}
		}
		signal.throwIfAborted();
		if (parseGitRemote(remoteUrl, gitlabHost).webUrl !== remote.webUrl || (await repositoryFacts(directory, gitlabHost))?.remoteUrl !== remote.webUrl) throw new Error("repository_remote_mismatch");
		signal.throwIfAborted();
		const workspace = await registry.create(directory, name?.trim() ?? `${platform}/${remote.name}`);
		await queueSync();
		const current = await db.project.findByWorkspace(workspace.id);
		if (!current) throw new Error("repository_registration_failed");
		return {
			project: current,
			workspaceId: workspace.id
		};
	})().finally(() => repositories.delete(remote.webUrl));
	repositories.set(remote.webUrl, task);
	return task;
}
function queueSync() {
	const task = (syncing ? syncing.then(synchronize, synchronize) : synchronize()).finally(() => {
		if (syncing === task) syncing = void 0;
	});
	syncing = task;
	return task;
}
async function synchronize() {
	factsCache.clear();
	const registry = getServerContext(server).workspaceRegistry;
	const gitlabHost = await gitlabChannelHost();
	await registerMeshWorkspaces(meshWorkspaceDirectories(), registry, gitlabHost);
	const previouslyEnabled = (await db.project.listAll()).filter((row) => row.enabled).map((row) => row.id);
	const available = [];
	const now = (/* @__PURE__ */ new Date()).toISOString();
	for (const workspace of registry.list()) {
		if (await workspace.status() !== "ok") continue;
		const facts = await repositoryFacts(workspace.path, gitlabHost);
		if (!facts) continue;
		const current = await db.project.findByWorkspace(workspace.id);
		if (!current && !facts.remoteUrl) continue;
		if (facts.remoteUrl) available.push(workspace.id);
		await db.project.upsertWorkspace({
			id: current?.id ?? workspace.id,
			workspaceId: workspace.id,
			name: workspace.title,
			directory: facts.directory,
			remoteUrl: facts.remoteUrl
		}, now);
	}
	await db.project.disableUnavailable(available, now);
	await db.project.keepSingleEnabledPerRemote(previouslyEnabled, now);
	await db.project.rebindMovedThreads(available, gitlabHost);
	return db.project.listAll();
}
async function registerMeshWorkspaces(directories, registry, gitlabHost) {
	const registered = registry.list();
	for (const directory of directories) {
		if (!isAbsolute(directory) || registered.some((item) => samePath(item.path, directory))) continue;
		try {
			const facts = await repositoryFacts(directory, gitlabHost);
			if (facts?.remoteUrl && samePath(facts.directory, directory) && !stopped$1) await registry.create(facts.directory, basename(facts.directory));
		} catch (error) {
			console.warn("[supermesh:ds-bot] 群工作区同步失败", error instanceof Error && "code" in error ? error.code : "workspace_unavailable");
		}
	}
}
async function repositoryFacts(directory, gitlabHost) {
	const key = `${resolve(directory)}\0${gitlabHost ?? ""}`;
	const cached = factsCache.get(key);
	if (cached && cached.expiresAt > Date.now()) return cached.value;
	let facts;
	try {
		facts = await worktree.peek(directory);
	} catch (error) {
		if (error instanceof Error && "code" in error && error.code === "ENOENT") return null;
		throw error;
	}
	let resolved;
	if (!facts?.remoteUrl) resolved = facts;
	else try {
		resolved = {
			...facts,
			remoteUrl: parseGitRemote(facts.remoteUrl, gitlabHost).webUrl
		};
	} catch {
		resolved = {
			...facts,
			remoteUrl: null
		};
	}
	factsCache.set(key, {
		value: resolved,
		expiresAt: Date.now() + FACTS_TTL_MS
	});
	return resolved;
}
async function gitlabChannelHost() {
	return (await db.channel.findById("gitlab"))?.host ?? void 0;
}
function collectionStatus(value) {
	let parsed;
	try {
		parsed = JSON.parse(value);
	} catch {
		return null;
	}
	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || !("ok" in parsed) || !("reasons" in parsed) || !("collectedAt" in parsed)) return null;
	const { ok, reasons, collectedAt } = parsed;
	if (typeof ok !== "boolean" || !Array.isArray(reasons) || typeof collectedAt !== "string") return null;
	return {
		ok,
		reasons: reasons.filter((reason) => typeof reason === "string"),
		collectedAt
	};
}
function samePath(left, right) {
	return process.platform === "win32" ? resolve(left).toLowerCase() === resolve(right).toLowerCase() : resolve(left) === resolve(right);
}
// src/server/routes/project.get.ts
var project_get_default = defineHandler(async () => {
	const projects = await project.list();
	return Promise.all(projects.map(async (item) => {
		const id = item.orchestratorSessionId ?? null;
		let status = "not_created";
		let sessionId = null;
		if (id) {
			const identity = await session.resolve(id);
			if (identity?.role === "manager" && identity.projectId === item.id) {
				const activity = await session.activity(id);
				status = activity.running ? "running" : activity.background ? "background" : activity.queued ? "queued" : "idle";
				sessionId = id;
			}
		}
		return {
			...item,
			session: {
				sessionId,
				status
			}
		};
	}));
});
// src/server/routes/project.post.ts
var project_post_default = defineHandler(async () => project.sync());
// src/server/routes/project.repository.post.ts
var project_repository_post_default = defineHandler(async (event) => {
	const body = await readBody(event);
	if (!body || typeof body.remoteUrl !== "string" || body.name !== void 0 && typeof body.name !== "string") throw new HTTPError({
		status: 400,
		message: "invalid_repository_request"
	});
	try {
		return await project.addRepository(body.remoteUrl, body.name, event.req.signal);
	} catch (error) {
		const reason = error instanceof Error ? error.message : "";
		const invalid = ["invalid_repository_remote", "invalid_workspace_name"].includes(reason);
		const conflict = ["repository_path_conflict", "repository_remote_mismatch"].includes(reason);
		const cancelled = reason === "repository_clone_cancelled";
		const message = invalid || conflict || cancelled || [
			"repository_clone_timeout",
			"repository_clone_failed",
			"repository_registration_failed"
		].includes(reason) ? reason : "repository_registration_failed";
		throw new HTTPError({
			status: invalid ? 400 : conflict ? 409 : cancelled ? 408 : message === "repository_clone_timeout" ? 504 : 502,
			message
		});
	}
});
// src/server/routes/scope.get.ts
var scope_get_default = defineHandler(async () => db.supervisorTicket.listAll());
// src/server/routes/session.[id].context.get.ts
var session__id__context_get_default = defineHandler(async (event) => {
	const id = getRouterParam(event, "id", { decode: true });
	if (!id?.trim()) throw new HTTPError({
		status: 400,
		message: "invalid_session"
	});
	const identity = await session.resolve(id);
	if (!identity) throw new HTTPError({
		status: 404,
		message: "unknown_session"
	});
	const context = await session.view(id, 0, 12e3);
	return {
		sessionId: id,
		role: identity.role,
		pendingCount: (await inbox.peek(id)).pendingCount,
		...context
	};
});
// src/server/routes/session.[id].mailbox.[messageId].patch.ts
var session__id__mailbox__messageId__patch_default = defineHandler(async (event) => {
	const body = await readBody(event);
	if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).some((key) => key !== "status") || body.status !== "done") throw new HTTPError({
		status: 400,
		message: "invalid_mail_patch"
	});
	const id = getRouterParam(event, "id", { decode: true });
	const messageId = getRouterParam(event, "messageId", { decode: true });
	if (!id?.trim() || !messageId?.trim()) throw new HTTPError({
		status: 400,
		message: "invalid_parameters"
	});
	const mailbox = await inbox.peek(id);
	if (!mailbox) throw new HTTPError({
		status: 404,
		message: "unknown_session"
	});
	const message = mailbox.messages.find((message) => message.id === messageId);
	if (!message) throw new HTTPError({
		status: 403,
		message: "scope_denied"
	});
	if (message.kind === "ask" && !message.answer) throw new HTTPError({
		status: 409,
		message: "answer_required"
	});
	return { completed: await inbox.complete(id, [messageId]) };
});
// src/server/routes/session.[id].mailbox.get.ts
var session__id__mailbox_get_default = defineHandler(async (event) => {
	const id = getRouterParam(event, "id", { decode: true });
	if (!id?.trim()) throw new HTTPError({
		status: 400,
		message: "invalid_session"
	});
	return { mailbox: await inbox.peek(id) };
});
// src/server/routes/session.orchestrator.put.ts
var session_orchestrator_put_default = defineHandler(async () => {
	try {
		return { sessionId: await session.create("orchestrator", {}) };
	} catch (error) {
		const message = error instanceof Error ? error.message : "session_open_failed";
		throw new HTTPError({
			status: message === "ambiguous_orchestrator_session" ? 409 : message === "runtime_stopping" ? 503 : 502,
			message
		});
	}
});
// src/utils/session-role.ts
function matchesSessionRole(candidate, identity) {
	if (!identity || identity.role !== candidate.role) return false;
	if (candidate.role === "manager") return identity.projectId === candidate.projectId;
	if (candidate.role === "supervisor") return identity.supervisorId === candidate.supervisorId;
	if (candidate.role === "worker") return identity.workerId === candidate.workerId;
	return true;
}
async function resolveVerifiedSessionRoles(candidates, resolve) {
	const seen = /* @__PURE__ */ new Set();
	const unique = candidates.filter((candidate) => {
		if (!candidate.sessionId || seen.has(candidate.sessionId)) return false;
		seen.add(candidate.sessionId);
		return true;
	});
	return (await Promise.all(unique.map(async (candidate) => {
		try {
			if (!matchesSessionRole(candidate, await resolve(candidate.sessionId))) return null;
			return {
				sessionId: candidate.sessionId,
				role: candidate.role
			};
		} catch (error) {
			if (error instanceof Error && error.message === "session_binding_conflict") return null;
			throw error;
		}
	}))).filter((entry) => entry !== null);
}
// src/server/routes/session.role.get.ts
var session_role_get_default = defineHandler(async () => {
	const [orchestratorSessionId, projects, supervisors, workerSessionIds] = await Promise.all([
		orchestratorId(() => storage.getItem("orchestrator.id")),
		db.project.listAll(),
		db.supervisor.listByStatus("active"),
		db.worker.listCurrentSessionIds()
	]);
	return { sessions: await resolveVerifiedSessionRoles([
		...orchestratorSessionId ? [{
			sessionId: orchestratorSessionId,
			role: "orchestrator"
		}] : [],
		...projects.flatMap((project) => project.orchestratorSessionId ? [{
			sessionId: project.orchestratorSessionId,
			role: "manager",
			projectId: project.id
		}] : []),
		...supervisors.flatMap((supervisor) => supervisor.sessionId ? [{
			sessionId: supervisor.sessionId,
			role: "supervisor",
			supervisorId: supervisor.id
		}] : []),
		...workerSessionIds.map((sessionId) => ({
			sessionId,
			role: "worker",
			workerId: sessionId
		}))
	], (id) => session.resolve(id)) };
});
// src/server/routes/setting.get.ts
var setting_get_default = defineHandler(async () => setting.load());
// src/server/routes/setting.patch.ts
var setting_patch_default = defineHandler(async (event) => {
	const body = await readBody(event);
	if (!body) throw new HTTPError({
		status: 400,
		message: "invalid_config"
	});
	try {
		return await setting.save(body);
	} catch (error) {
		if (error instanceof TypeError && error.message === "invalid_config") throw new HTTPError({
			status: 400,
			message: "invalid_config"
		});
		throw error;
	}
});
// src/server/routes/status.get.ts
var status_get_default = defineHandler(async () => {
	const [projects, runningWorkers, queuedWorkers, messages, orchestratorSessionId] = await Promise.all([
		db.project.listAll(),
		db.worker.listRunning(),
		db.worker.listQueued(),
		delivery.listRecent(),
		session.findOrchestrator()
	]);
	const bindings = [...orchestratorSessionId ? [{ sessionId: orchestratorSessionId }] : [], ...projects.flatMap((item) => item.orchestratorSessionId ? [{ sessionId: item.orchestratorSessionId }] : [])];
	const activities = await Promise.all(bindings.map(async (binding) => await session.resolve(binding.sessionId) ? await session.activity(binding.sessionId) : {
		running: false,
		background: false,
		queued: false
	}));
	const failed = messages.find(isBlockedDelivery);
	const failedThread = failed?.threadId ? await db.thread.findById(failed.threadId) : failed?.triggerId ? await db.trigger.findById(failed.triggerId).then((trigger) => trigger ? db.thread.findById(trigger.threadId) : void 0) : void 0;
	const active = activities.some((activity) => activity.running || activity.background);
	const queued = queuedWorkers.length > 0 || activities.some((activity) => activity.queued);
	return {
		state: failed ? "delivery_failed" : runningWorkers.length || active ? "running" : queued ? "queued" : "idle",
		reason: failed ? [formatDeliveryError(failed.deliveryError) ?? "投递失败", failedThread ? formatDeliveryTarget(failedThread) : null].filter(Boolean).join(" · ") : null
	};
});
// src/server/routes/subscription.get.ts
var subscription_get_default = defineHandler(async () => db.ticketThread.listAll());
// src/server/routes/supervisor.get.ts
var supervisor_get_default = defineHandler(async () => db.supervisor.listActive());
// src/server/routes/thread.get.ts
var thread_get_default = defineHandler(async () => db.thread.listRecent(1e3));
// src/server/routes/ticket.[id].authorization.post.ts
var ticket__id__authorization_post_default = defineHandler(async (event) => {
	const id = getRouterParam(event, "id", { decode: true });
	const body = await readBody(event);
	const validShape = body && typeof body === "object" && !Array.isArray(body) && Object.keys(body).every((key) => key === "confirm") && body.confirm === true;
	if (!id?.trim() || !validShape) throw new HTTPError({
		status: 400,
		message: "confirmation_required"
	});
	if (!await db.ticket.findById(id)) throw new HTTPError({
		status: 404,
		message: "not_found"
	});
	try {
		await authorization.confirm(id);
	} catch (error) {
		if (error instanceof Error && error.message === "工单已结束") throw new HTTPError({
			status: 409,
			message: "ticket_closed"
		});
		throw error;
	}
	return { authorizations: await db.ticketAuthorization.listByTicket(id) };
});
// src/server/routes/ticket.[id].get.ts
var ticket__id__get_default = defineHandler(async (event) => {
	const id = getRouterParam(event, "id", { decode: true });
	if (!id?.trim()) throw new HTTPError({
		status: 400,
		message: "invalid_ticket"
	});
	const ticket = await db.ticket.findById(id);
	if (!ticket) throw new HTTPError({
		status: 404,
		message: "not_found"
	});
	const [project, executions, outgoing, incoming, subscriptions, contextLinks, inbox, authorizations, followups, settings, runningWorkers, queuedWorkers] = await Promise.all([
		db.project.findById(ticket.projectId),
		db.worker.listByTicket(id),
		db.ticketLink.listByTicket(id),
		db.ticketLink.listByRelated(id),
		db.ticketThread.listByTicket(id),
		db.ticketContextThread.listEntries(id),
		db.inbox.listByTicket(id),
		db.ticketAuthorization.listByTicket(id),
		triggerRouting.ticketFollowups(id),
		setting.load(),
		db.worker.listRunning(),
		db.worker.listQueued()
	]);
	const threads = (await Promise.all(subscriptions.map((link) => db.thread.findById(link.threadId)))).filter((topic) => topic !== void 0);
	const topics = await Promise.all(threads.map(async (thread) => ({
		...thread,
		issueState: await db.ticketThread.issueState(thread)
	})));
	const triggers = (await Promise.all(topics.map((topic) => db.trigger.listByThread(topic.id)))).flat();
	const contexts = await Promise.all(contextLinks.map(async (context) => {
		const topic = await db.thread.findById(context.threadId) ?? context.thread;
		return {
			...context,
			thread: {
				...topic,
				issueState: await db.ticketThread.issueState(topic)
			},
			triggers: await db.trigger.listByThread(context.threadId, 20)
		};
	}));
	const dependencies = [...outgoing, ...incoming.filter((link) => !outgoing.some((other) => other.ticketId === link.ticketId && other.relatedId === link.relatedId && other.kind === link.kind))];
	const state = deriveTicketState({
		ticket,
		latestWorker: latestWorker(executions) ?? null,
		pendingAsk: inbox.some((message) => message.kind === "ask" && message.status === "pending")
	});
	const queue = workerQueueStatus(settings, runningWorkers, queuedWorkers, id);
	const waitingForSlot = ticket.status === "queued" && queue.position !== null && !ticket.paused && !state.prepareError;
	return {
		ticket: {
			...ticket,
			prepareError: state.prepareError
		},
		stage: state.stage,
		project: project ?? null,
		executions,
		dependencies,
		subscriptions,
		topics,
		contexts,
		triggers,
		inbox,
		authorizations,
		followups,
		queue: {
			...queue,
			waitingForSlot
		}
	};
});
// src/server/routes/ticket.[id].patch.ts
var ticket__id__patch_default = defineHandler(async (event) => {
	const id = getRouterParam(event, "id", { decode: true });
	const body = await readBody(event);
	const allowed = [
		"reason",
		"paused",
		"status"
	];
	const validShape = body && typeof body === "object" && !Array.isArray(body) && Object.keys(body).every((key) => allowed.includes(key)) && (body.paused === void 0 || typeof body.paused === "boolean") && (body.status === void 0 || body.status === "cancelled") && (body.reason === void 0 || typeof body.reason === "string" && body.reason.trim().length > 0) && (body.paused !== void 0 || body.status !== void 0);
	if (!id?.trim() || !validShape) throw new HTTPError({
		status: 400,
		message: "invalid_ticket_patch"
	});
	const ticket = await db.ticket.findById(id);
	if (!ticket) throw new HTTPError({
		status: 404,
		message: "not_found"
	});
	if ([
		"done",
		"completed",
		"cancelled"
	].includes(ticket.status)) throw new HTTPError({
		status: 409,
		message: "ticket_closed"
	});
	const now = (/* @__PURE__ */ new Date()).toISOString();
	if (body.status === "cancelled") {
		await worker.cancel(id);
		await db.ticket.finish(id, "cancelled", now, now, body.reason ?? "cancelled_by_user");
		await worker.archiveSessions(id);
		return await db.ticket.findById(id);
	}
	if (body.paused === false) {
		const decision = await authorization.recheck(id);
		if (!decision.allowed) throw new HTTPError({
			status: 409,
			message: `authorization_denied:${decision.reason ?? "invalid"}`
		});
	}
	const updated = await db.ticket.setPausedIfOpen(id, body.paused, now);
	if (!updated) throw new HTTPError({
		status: 409,
		message: "ticket_closed"
	});
	return updated;
});
// src/server/routes/ticket.count.get.ts
var ticket_count_get_default = defineHandler(async (event) => {
	const query = getQuery(event);
	return db.ticket.countFiltered({
		query: query.query || void 0,
		channel: query.channel || void 0,
		projectId: query.projectId || void 0,
		hasPrOnly: query.hasPrOnly === "true"
	});
});
// src/server/routes/ticket.current.get.ts
var ticket_current_get_default = defineHandler(async () => {
	const [runningWorkers, queuedWorkers, openTickets] = await Promise.all([
		db.worker.listRunning(),
		db.worker.listQueued(),
		db.ticket.listOpen()
	]);
	const runningTicketIds = new Set(runningWorkers.map((worker) => worker.ticketId));
	const activeWorkers = [...new Map([...queuedWorkers, ...runningWorkers].map((worker) => [worker.id, worker])).values()];
	const ticketMap = new Map(openTickets.map((ticket) => [ticket.id, ticket]));
	for (const ticket of await Promise.all([...new Set(activeWorkers.map((worker) => worker.ticketId))].filter((id) => !ticketMap.has(id)).map((id) => db.ticket.findById(id)))) if (ticket) ticketMap.set(ticket.id, ticket);
	const tickets = [...ticketMap.values()].filter((ticket) => ![
		"closed",
		"done",
		"completed",
		"cancelled"
	].includes(ticket.status) || runningTicketIds.has(ticket.id));
	return Promise.all(tickets.map(async (ticket) => {
		const [workers, inbox] = await Promise.all([db.worker.listByTicket(ticket.id), db.inbox.listByTicket(ticket.id)]);
		const state = deriveTicketState({
			ticket,
			latestWorker: latestWorker(workers) ?? null,
			pendingAsk: inbox.some((message) => message.kind === "ask" && message.status === "pending")
		});
		return {
			...ticket,
			prepareError: state.prepareError,
			stage: state.stage
		};
	}));
});
// src/server/routes/ticket.get.ts
var ticket_get_default = defineHandler(async (event) => {
	const query = getQuery(event);
	const page = Math.max(1, Number(query.page) || 1);
	const pageSize = Math.max(1, Math.min(100, Number(query.pageSize) || 8));
	const [result, settings, runningWorkers, queuedWorkers] = await Promise.all([
		db.ticket.findManyPage(page, pageSize, {
			query: query.query || void 0,
			channel: query.channel || void 0,
			projectId: query.projectId || void 0,
			status: query.status,
			hasPrOnly: query.hasPrOnly === "true"
		}),
		setting.load(),
		db.worker.listRunning(),
		db.worker.listQueued()
	]);
	return {
		...result,
		page,
		pageSize,
		queue: workerQueueStatus(settings, runningWorkers, queuedWorkers)
	};
});
// src/service/topic.ts
function latestAdmission(event) {
	return event.dispositions.filter((item) => item.stage === "admission").at(-1);
}
function eventStatus(event) {
	const admission = latestAdmission(event);
	if (admission && admission.outcome !== "admitted") return "filtered";
	if (event.deliveries.some((item) => item.status === "stalled")) return "stalled";
	if (event.deliveries.some((item) => item.status === "pending")) return "pending";
	return event.deliveries.length ? "done" : "not-delivered";
}
function matchEvent(event, filters, thread, projectName) {
	const query = (filters.query ?? "").trim().toLocaleLowerCase();
	if (filters.channel && filters.channel !== "all" && event.channel !== filters.channel) return false;
	if (filters.kind && filters.kind !== "all" && event.kind !== filters.kind) return false;
	if (filters.mentionedOnly && !event.mentioned) return false;
	if (filters.status && filters.status !== "all") {
		if (eventStatus(event) !== filters.status) return false;
	}
	if (query) {
		if (![
			event.id,
			event.actor,
			event.channel,
			thread.refId,
			projectName,
			event.ref,
			thread.title,
			event.text,
			...event.tickets
		].filter(Boolean).join(" ").toLocaleLowerCase().includes(query)) return false;
	}
	return true;
}
const topic = defineService({
	async page(filters, page = 1, pageSize = 5) {
		const size = Math.max(1, Math.min(100, pageSize));
		const rows = await collect(filters);
		const offset = (Math.max(1, page) - 1) * size;
		return {
			data: rows.slice(offset, offset + size),
			total: rows.length,
			page: Math.max(1, page),
			pageSize: size
		};
	},
	/** 统计卡片用：按话题去重的全量计数，与分页和当前页数据无关。 */
	async count(filters) {
		const rows = await collect({
			...filters,
			status: void 0
		});
		const counts = {
			all: rows.length,
			pending: 0,
			done: 0,
			stalled: 0,
			filtered: 0
		};
		for (const row of rows) {
			const status = eventStatus(row.latest);
			if (status === "pending") counts.pending++;
			else if (status === "done") counts.done++;
			else if (status === "stalled") counts.stalled++;
			else if (status === "filtered") counts.filtered++;
		}
		return counts;
	}
});
/** 按筛选条件装配全量话题行（未分页），page 与 count 共用。 */
async function collect(filters) {
	const [triggers, threads, projects, subscriptions, deliveries] = await Promise.all([
		db.trigger.listRecent(1e3),
		db.thread.listRecent(1e3),
		db.project.listAll(),
		db.ticketThread.listAll(),
		db.inbox.listRecent(1e3)
	]);
	const triggerIds = triggers.map((item) => item.id);
	const [dispositions, routes] = await Promise.all([db.triggerDisposition.listByTriggers(triggerIds), db.triggerRoute.listStates(triggerIds)]);
	const dispositionsByTrigger = /* @__PURE__ */ new Map();
	for (const row of dispositions) {
		const list = dispositionsByTrigger.get(row.triggerId);
		if (list) list.push(row);
		else dispositionsByTrigger.set(row.triggerId, [row]);
	}
	const threadById = new Map(threads.map((item) => [item.id, item]));
	const projectById = new Map(projects.map((item) => [item.id, item]));
	const ticketsByThread = /* @__PURE__ */ new Map();
	for (const link of subscriptions) {
		const list = ticketsByThread.get(link.threadId);
		if (list) list.push(link.ticketId);
		else ticketsByThread.set(link.threadId, [link.ticketId]);
	}
	const deliveriesByTrigger = /* @__PURE__ */ new Map();
	for (const message of deliveries) {
		if (!message.triggerId) continue;
		const entry = {
			target: message.type,
			project: message.projectId ? projectById.get(message.projectId)?.name : void 0,
			ticketId: message.ticketId ?? void 0,
			status: inboxDisplayStatus(message),
			read: Boolean(message.readAt),
			attempts: message.deliveryAttempts,
			error: formatDeliveryError(message.deliveryError) ?? void 0
		};
		const list = deliveriesByTrigger.get(message.triggerId);
		if (list) list.push(entry);
		else deliveriesByTrigger.set(message.triggerId, [entry]);
	}
	const grouped = /* @__PURE__ */ new Map();
	for (const item of triggers) {
		const thread = threadById.get(item.threadId);
		if (!thread) continue;
		const projectName = thread.projectId ? projectById.get(thread.projectId)?.name : void 0;
		const route = routes.get(item.id);
		const event = {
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
				id: thread.id,
				kind: thread.kind,
				ref: thread.refId,
				title: thread.title,
				triage: thread.triage,
				project: projectName,
				url: thread.url ?? void 0
			},
			tickets: ticketsByThread.get(thread.id) ?? [],
			deliveries: deliveriesByTrigger.get(item.id) ?? [],
			dispositions: dispositionsByTrigger.get(item.id) ?? [],
			route: {
				requeued: route?.requeued ?? false,
				requeuedAt: route?.requeuedAt ?? null,
				fanout: route?.fanouts ?? [],
				handbacks: route?.handbacks ?? []
			}
		};
		if (!matchEvent(event, filters, thread, projectName)) continue;
		const events = grouped.get(thread.id) ?? [];
		events.push(event);
		grouped.set(thread.id, events);
	}
	const rows = [...grouped.values()].map((events) => {
		events.sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || b.id.localeCompare(a.id));
		return {
			latest: events[0],
			events
		};
	});
	rows.sort((a, b) => Date.parse(b.latest.at) - Date.parse(a.latest.at) || b.latest.id.localeCompare(a.latest.id));
	return rows;
}
// src/server/routes/topic.count.get.ts
var topic_count_get_default = defineHandler(async (event) => {
	const query = getQuery(event);
	return topic.count({
		query: query.query || void 0,
		channel: query.channel || void 0,
		kind: query.kind,
		mentionedOnly: query.mentionedOnly === "true"
	});
});
// src/server/routes/topic.get.ts
var topic_get_default = defineHandler(async (event) => {
	const query = getQuery(event);
	const page = Math.max(1, Number(query.page) || 1);
	const pageSize = Math.max(1, Math.min(100, Number(query.pageSize) || 5));
	return topic.page({
		query: query.query,
		channel: query.channel,
		status: query.status,
		kind: query.kind,
		mentionedOnly: query.mentionedOnly === "true"
	}, page, pageSize);
});
// src/server/routes/trigger.disposition.get.ts
var trigger_disposition_get_default = defineHandler(async () => triggerRouting.traces());
// src/server/routes/trigger.get.ts
var trigger_get_default = defineHandler(async () => {
	const triggers = await db.trigger.listRecent();
	const contexts = await db.triggerThread.listContextThreadsFor(triggers.map((trigger) => trigger.id));
	const byTrigger = /* @__PURE__ */ new Map();
	for (const context of contexts) {
		const list = byTrigger.get(context.triggerId) ?? [];
		list.push(context);
		byTrigger.set(context.triggerId, list);
	}
	return triggers.map((trigger) => ({
		...trigger,
		contexts: byTrigger.get(trigger.id) ?? []
	}));
});
// src/server/routes/worker.get.ts
var worker_get_default = defineHandler(async () => {
	const [running, queued] = await Promise.all([db.worker.listRunning(), db.worker.listQueued()]);
	return [...new Map([...queued, ...running].map((worker) => [worker.id, worker])).values()];
});
// src/server/index.ts
const authorize = defineHandler(async (event) => {
	const options = getServerOptions(event);
	event.res.headers.set("cache-control", "no-store");
	const admission = await options.admit(event);
	if ("rejection" in admission) {
		if (admission.rejection === 403) throw new HTTPError({
			status: 403,
			message: "origin_denied"
		});
		throw new HTTPError({
			status: 401,
			message: "owner_required"
		});
	}
	if (admission.peer.principal.kind !== "owner") throw new HTTPError({
		status: 401,
		message: "owner_required"
	});
});
const server = defineWebServer((app) => {
	app.use(authorize);
	app.get("/api/supermesh/project", project_get_default);
	app.post("/api/supermesh/project", project_post_default);
	app.patch("/api/supermesh/project/:id", project__id__patch_default);
	app.put("/api/supermesh/project/:id/session", project__id__session_put_default);
	app.post("/api/supermesh/repository", project_repository_post_default);
	app.get("/api/supermesh/ticket", ticket_get_default);
	app.get("/api/supermesh/ticket/count", ticket_count_get_default);
	app.get("/api/supermesh/ticket/current", ticket_current_get_default);
	app.get("/api/supermesh/ticket/:id", ticket__id__get_default);
	app.post("/api/supermesh/ticket/:id/authorization", ticket__id__authorization_post_default);
	app.patch("/api/supermesh/ticket/:id", ticket__id__patch_default);
	app.get("/api/supermesh/administrator", administrator_get_default);
	app.post("/api/supermesh/administrator/migrate", administrator_migrate_post_default);
	app.post("/api/supermesh/ask/:id/answer", ask__id__answer_post_default);
	app.get("/api/supermesh/worker", worker_get_default);
	app.get("/api/supermesh/supervisor", supervisor_get_default);
	app.get("/api/supermesh/scope", scope_get_default);
	app.get("/api/supermesh/node", node_get_default);
	app.get("/api/supermesh/edge", edge_get_default);
	app.get("/api/supermesh/group", group_get_default);
	app.get("/api/supermesh/status", status_get_default);
	app.get("/api/supermesh/message", message_get_default);
	app.get("/api/supermesh/pending", pending_get_default);
	app.get("/api/supermesh/delivery", delivery_get_default);
	app.post("/api/supermesh/delivery/ack", delivery_ack_post_default);
	app.get("/api/supermesh/thread", thread_get_default);
	app.get("/api/supermesh/trigger/disposition", trigger_disposition_get_default);
	app.get("/api/supermesh/trigger", trigger_get_default);
	app.get("/api/supermesh/topic", topic_get_default);
	app.get("/api/supermesh/topic/count", topic_count_get_default);
	app.get("/api/supermesh/subscription", subscription_get_default);
	app.get("/api/supermesh/channel", channel_get_default);
	app.put("/api/supermesh/channel/:id/configuration", channel__id__configuration_put_default);
	app.put("/api/supermesh/channel/:id/administrators", channel__id__administrators_put_default);
	app.delete("/api/supermesh/channel/:id/credential", channel__id__credential_delete_default);
	app.delete("/api/supermesh/channel/ds-bot/role/:botId", channel_ds_bot_role__botId__delete_default);
	app.post("/api/supermesh/channel/:id/authentication", channel__id__authentication_post_default);
	app.get("/api/supermesh/channel/:id/authentication/:authenticationId", channel__id__authentication__authenticationId__get_default);
	app.get("/api/supermesh/chat/member", chat_member_get_default);
	app.get("/api/supermesh/chat/room", chat_room_get_default);
	app.get("/api/supermesh/chat/room/:channelId/:chatId", chat_room__channelId___chatId__get_default);
	app.post("/api/supermesh/chat/room/:channelId/:chatId/observe", chat_room__channelId___chatId__observe_post_default);
	app.patch("/api/supermesh/chat/observer/criteria", chat_observer_criteria_patch_default);
	app.get("/api/supermesh/setting", setting_get_default);
	app.patch("/api/supermesh/setting", setting_patch_default);
	app.get("/api/supermesh/agent/model", agent_model_get_default);
	app.patch("/api/supermesh/agent/model", agent_model_patch_default);
	app.get("/api/supermesh/agent/model/catalog", agent_model_catalog_get_default);
	app.get("/api/supermesh/agent/preset", agent_preset_get_default);
	app.patch("/api/supermesh/agent/preset", agent_preset_patch_default);
	app.put("/api/supermesh/session/orchestrator", session_orchestrator_put_default);
	app.get("/api/supermesh/session/role", session_role_get_default);
	app.get("/api/supermesh/session/:id/context", session__id__context_get_default);
	app.get("/api/supermesh/session/:id/mailbox", session__id__mailbox_get_default);
	app.patch("/api/supermesh/session/:id/mailbox/:messageId", session__id__mailbox__messageId__patch_default);
});
// src/service/archive.ts
const archive = defineService({ async session(id, options) {
	const settings = await setting.load();
	if (!options?.force && !settings.autoArchiveWorkers) return false;
	const ctx = getServerContext(server);
	if (ctx.workspaceRegistry.archivedSessionIds.includes(id)) return false;
	await session.stop(id).catch(() => void 0);
	for (let attempt = 0; attempt < 3; attempt++) try {
		await ctx.workspaceRegistry.archiveSession(id, { stopActivity: true });
		return true;
	} catch (error) {
		if (error instanceof Error && error.name === "WorkspaceUnknownSessionError") return false;
		if (attempt === 2) {
			ctx.logger.warn("supermesh: archiving session %s failed: %s", id, error instanceof Error ? error.message : String(error));
			return false;
		}
		await new Promise((resolve) => setTimeout(resolve, 500));
	}
	return false;
} });
// src/service/worker.prompt.ts
const REVISION_SUFFIX_RE = /:revision:(\d+)$/;
const SOURCE_ID_RE = /\b(?:th|tr):[a-f0-9]+\b/g;
const TRIGGER_KIND_LABELS = {
	comment: "评论",
	open: "新建",
	close: "关闭",
	ci: "CI 变化",
	push: "推送"
};
function formatWorkerExecutionConfig(settings) {
	const lines = ["执行配置：", `Auto Merge：${settings.autoMerge ? "开启" : "关闭"}`];
	if (settings.autoMerge) lines.push(`Auto Merge Max Lines：${settings.autoMergeMaxLines}`);
	return lines.join("\n");
}
function triggerDetailLabel(latest) {
	if (!latest) return null;
	const revision = REVISION_SUFFIX_RE.exec(latest.id)?.[1];
	if (revision) return `第 ${revision} 次修订`;
	if (latest.ref === "passive_batch") return "群聊旁听";
	return TRIGGER_KIND_LABELS[latest.kind] ?? latest.kind;
}
function sourceHeadline(source) {
	const target = parseThreadTarget({
		channelId: source.thread?.channelId,
		kind: source.thread?.kind,
		refId: source.thread?.refId,
		threadId: source.threadId,
		url: source.thread?.url
	});
	const detail = triggerDetailLabel(source.latest);
	let headline;
	if (target.type === "forge") {
		const isPull = target.kind === "pull" || source.thread?.kind === "pull" || /^github:pull:/i.test(source.latest?.id ?? "");
		const meta = [target.symbol === "!" ? "MR" : isPull ? "PR" : "Issue", detail].filter(Boolean).join(" · ");
		headline = `${target.repo}${target.symbol}${target.number}（${meta}）`;
	} else if (target.type === "branch_ci") {
		const meta = ["分支 CI", detail].filter(Boolean).join(" · ");
		headline = `${middleEllipsis(`${target.repo}:${target.branch}`, 48)}（${meta}）`;
	} else if (target.type === "chat") {
		const channelName = formatChannelName(source.thread?.channelId ?? source.threadId.split(":")[0] ?? "");
		const scopeName = target.scope === "direct" ? "私聊" : "群聊";
		const cleanTitle = source.thread?.title ? sanitizeChatTitle(source.thread.title) : "";
		const base = !cleanTitle || cleanTitle === target.chatId || isOpaqueIdentifier(cleanTitle) ? `${channelName}${scopeName}` : cleanTitle;
		headline = detail ? `${base}（${detail}）` : base;
	} else {
		const cleanTitle = source.thread?.title ? sanitizeChatTitle(source.thread.title) : "";
		const base = !cleanTitle || isOpaqueIdentifier(cleanTitle) ? formatChannelName(source.thread?.channelId ?? "话题") : cleanTitle;
		headline = detail ? `${base}（${detail}）` : base;
	}
	return headline;
}
function formatWorkerSourceLines(sources, refs, context = "") {
	const lines = [];
	const mentioned = new Set(context.match(SOURCE_ID_RE));
	for (const [threadId, group] of Map.groupBy(sources, (source) => source.threadId)) {
		const ids = /* @__PURE__ */ new Set([refs.short("th", threadId)]);
		for (const { latest } of group) if (latest) ids.add(refs.short("tr", latest.id));
		const missing = [...ids].filter((id) => !mentioned.has(id));
		if (!missing.length) continue;
		const headline = refs.text(sourceHeadline(group[0]));
		lines.push(headline);
		const inTitle = headline.match(SOURCE_ID_RE);
		const labels = missing.filter((id) => !inTitle?.includes(id));
		if (labels.length) lines.push(labels.join(" "));
	}
	return lines;
}
function formatWorkerDispatchPrompt(input, refs) {
	const checkout = input.worktree === false ? "工作目录：项目原目录（worktree: false）。先核对当前分支和已有改动，不切分支、不覆盖或提交他人改动；仅按明确授权直推或发布，不默认开 PR。" : "";
	const context = refs.text([
		`${input.ticket.id}: ${input.ticket.title}`,
		!input.dispatched && input.ticket.description,
		!input.dispatched && formatWorkerExecutionConfig(input.settings),
		checkout,
		input.dispatched && (input.recoveryNote ?? input.resumeNote)
	].filter(Boolean).join("\n"));
	const note = !input.dispatched && input.recoveryNote ? refs.text(input.recoveryNote) : "";
	const sourceLines = formatWorkerSourceLines(input.sources, refs, `${context}\n${note}`);
	return [
		context,
		...sourceLines.length ? ["来源话题：", ...sourceLines] : [],
		note
	].filter(Boolean).join("\n");
}
// src/service/worker.ts
const eventQueues = /* @__PURE__ */ new Map();
let recoveryId = randomUUID();
let stopped = false;
let observing = false;
let slotTail = Promise.resolve();
let slotActive = 0;
/** 终态：不再派工、不再投递、授权已收回。 */
const closed = (ticket) => ticket.status === "done" || ticket.status === "completed" || ticket.status === "cancelled";
async function withSlotLock(work) {
	const previous = slotTail;
	let release;
	slotTail = new Promise((resolve) => {
		release = resolve;
	});
	slotActive++;
	await previous;
	try {
		return await work();
	} finally {
		slotActive--;
		release();
	}
}
async function yieldBackgroundSlot() {
	const ctx = getServerContext(server);
	const running = (await db.worker.listRunning()).filter((worker) => normalizeWorkerPriority(worker.priority) === "background").sort((left, right) => {
		return (left.reportState === "ready" || left.reportState === "failed" ? 1 : 0) - (right.reportState === "ready" || right.reportState === "failed" ? 1 : 0) || (right.startedAt ?? right.createdAt).localeCompare(left.startedAt ?? left.createdAt) || right.createdAt.localeCompare(left.createdAt) || right.id.localeCompare(left.id);
	});
	for (const candidate of running) {
		const now = (/* @__PURE__ */ new Date()).toISOString();
		const ticket = await db.ticket.findById(candidate.ticketId);
		if (!ticket || closed(ticket)) {
			await db.worker.end(candidate.id, "stopped", now);
			return true;
		}
		let agent = null;
		try {
			agent = await session.lookup(candidate.id);
		} catch {
			agent = null;
		}
		try {
			if (agent) {
				await session.cancel(candidate.id, false);
				await agent.whenIdle();
			}
			await db.worker.requeue(candidate.id);
			await db.ticket.setOpenStatus(ticket.id, "queued", now);
			ctx.logger.info("supermesh: worker %s yielded its slot for human priority (ticket=%s)", candidate.id, candidate.ticketId);
			return true;
		} catch (error) {
			ctx.logger.warn("supermesh: unable to yield background worker %s: %s", candidate.id, error instanceof Error ? error.message : String(error));
		}
	}
	return false;
}
async function resumeWithPriority(id, at, options = {}) {
	return withSlotLock(async () => {
		const current = await db.worker.findById(id);
		if (!current || current.status !== "ended") return false;
		const priority = options.priority ?? normalizeWorkerPriority(current.priority);
		if (priority === "human" && current.priority !== "human") await db.worker.setPriority(id, "human");
		const settings = await setting.load();
		let running = await db.worker.listRunning();
		if (!canStartWorker(priority, countWorkerSlots(running), settings) && priority === "human" && running.some((worker) => worker.id !== id && normalizeWorkerPriority(worker.priority) === "background")) {
			if (await yieldBackgroundSlot()) running = await db.worker.listRunning();
		}
		if (!canStartWorker(priority, countWorkerSlots(running), settings) && !options.allowOverCap) return false;
		return db.worker.resume(id, at, options.direct);
	});
}
/** 重派复用同一个会话时只发这句：完整派工指令已经在会话里，不要再铺一遍。 */
const RESUME_NOTE = "恢复继续：会话里已有完整派工指令，不要重做已经做过的步骤。先核对目录、git 历史与渠道的当前事实，再决定下一步；不要重复开 PR 或发布评论。";
const DISPATCH_REMINDER_DELAY_MS = 6e4;
const dispatchNoticeId = (ticketId) => `supermesh:dispatch:${ticketId}`;
/**
* 票进终态后回收它名下所有已结束的 Worker：会话归档、.agents/worktrees 下的工作树删除，并留下审计日志。
* 结单即视为任务完成，删除工作树不再以有没有未提交改动为前提；未结单的票只归档干净的专用会话。
*/
const archiveEndedWorkers = singlet((ticketId) => `worker:archive:${ticketId}`, async (ticketId) => {
	const ticket = await db.ticket.findById(ticketId);
	if (!ticket) return;
	const finished = closed(ticket);
	const project = finished ? await db.project.findById(ticket.projectId) : void 0;
	const ctx = getServerContext(server);
	for (const current of await db.worker.listByTicket(ticketId)) {
		if (current.status !== "ended" || !current.startedAt) continue;
		if (!finished && !await session.isDedicatedWorker(current.id).catch(() => false)) continue;
		if (await archive.session(current.id, finished ? { force: true } : void 0).catch((error) => {
			ctx.logger.warn("supermesh: archiving worker %s failed: %s", current.id, error instanceof Error ? error.message : String(error));
			return false;
		})) ctx.logger.info("supermesh: reclaimed worker session ticket=%s session=%s at=%s", ticketId, current.id, (/* @__PURE__ */ new Date()).toISOString());
		if (!finished || !project || !current.worktree || current.branch === "") continue;
		if (await db.worker.hasActiveWorktree(current.worktree, current.id)) continue;
		const reclaimed = await worktree.reclaim(project.directory, current.worktree).catch(() => null);
		if (!reclaimed || !reclaimed.path && !reclaimed.missing) continue;
		await db.worker.update(current.id, { worktree: null });
		if (reclaimed.path) ctx.logger.info("supermesh: reclaimed worker worktree ticket=%s session=%s path=%s at=%s", ticketId, current.id, reclaimed.path, (/* @__PURE__ */ new Date()).toISOString());
	}
});
const finish = singlet((current) => `worker:finish:${current.id}`, async (current, reason) => {
	const worker = await db.worker.findById(current.id);
	if (!worker || worker.status === "ended") return;
	const asks = (await db.inbox.listByTicket(worker.ticketId)).filter((message) => message.kind === "ask" && message.workerId === worker.id);
	if (!reason) {
		if (asks.some(isOpenAsk)) {
			await deferWhileWaiting(worker);
			return;
		}
		const answered = asks.filter((message) => message.answer);
		if (answered.length) {
			const receipts = await session.receipts(worker.id);
			if (answered.some((message) => !receipts.some((receipt) => receipt.requestId === `supermesh:answer:${message.id}`))) {
				await deferWhileWaiting(worker);
				return;
			}
		}
	}
	if (stopped) return;
	const activity = await session.activity(worker.id).catch(() => null);
	if (stopped || !activity || activity.running || activity.queued) return;
	const now = (/* @__PURE__ */ new Date()).toISOString();
	await db.worker.setBackgroundUntil(worker.id, null);
	await db.worker.end(worker.id, reason ?? (worker.reportState === "failed" ? "failed" : "completed"), now);
	const ticket = await db.ticket.findById(worker.ticketId);
	if (ticket && !closed(ticket)) {
		if (ticket.prState === "merged" || ticket.prState === "closed") await finishTicket(ticket.id, "done", now, now);
		else if (!reason && worker.reportState === "dropped") await finishTicket(ticket.id, "completed", now, now);
		else if (!reason && worker.reportState === "ready") await settleReady(ticket, now);
		else await db.ticket.setOpenStatus(ticket.id, "idle", now);
	}
	const ended = await db.ticket.findById(worker.ticketId);
	if (ended && closed(ended)) await archiveEndedWorkers(ended.id);
	await notifyRouter(worker, reason);
});
const worker = defineService({
	start() {
		if (singlet.busy("worker:slots") || eventQueues.size || slotActive > 0) throw new Error("worker_busy");
		stopped = false;
		observing = true;
		recoveryId = randomUUID();
		return async () => {
			stopped = true;
			observing = false;
			const slotPending = () => slotActive > 0;
			while (singlet.keys().some((key) => key.startsWith("worker:")) || eventQueues.size || slotPending()) await Promise.allSettled([
				singlet.drain(),
				slotTail,
				...[...eventQueues.values()]
			]);
		};
	},
	async resumeOnInput(agent, signal, owner) {
		const id = agent.session.id;
		await eventQueues.get(id);
		if (stopped || signal.aborted) return { allowed: false };
		const identity = await session.resolve(id);
		if (identity?.role !== "worker" || identity.workerId !== id || !identity.ticketId || !identity.projectId) return {
			allowed: false,
			notice: owner ? "当前执行会话没有可继续的 Worker 身份；请让项目编排重新派工。" : void 0
		};
		const ticket = await db.ticket.findById(identity.ticketId);
		if (!ticket) return {
			allowed: false,
			notice: owner ? "工单不存在，Worker 不能继续执行。" : void 0
		};
		if (closed(ticket)) {
			const status = ticket.status === "cancelled" ? "已取消" : "已结束";
			const next = ticket.status === "cancelled" ? "请在来源话题重新发起，由主编排重新分诊或让项目编排新建工单。" : "请回到来源话题重新唤起工单，或让项目编排新建工单。";
			return {
				allowed: false,
				notice: owner ? `工单 ${ticket.id} ${status}（${ticket.status}），Worker 不能继续执行或修改外部状态。${next}` : void 0
			};
		}
		const worker = await db.worker.findById(id);
		if (!worker) return {
			allowed: false,
			notice: owner ? `工单 ${ticket.id} 的 Worker 记录不存在；请让项目编排重新派工。` : void 0
		};
		if (worker.status !== "ended") return { allowed: true };
		if (!owner) return { allowed: false };
		const current = await db.worker.findDirectExecution(id);
		if (!current) return {
			allowed: false,
			notice: await directInputNotice(ticket, worker, identity.projectId)
		};
		const project = await db.project.findById(identity.projectId);
		if (!project?.enabled) return {
			allowed: false,
			notice: await directInputNotice(ticket, worker, identity.projectId)
		};
		try {
			if (!(await session.workerWorkspace(project)).sessionIds.includes(id)) return {
				allowed: false,
				notice: await directInputNotice(ticket, worker, identity.projectId)
			};
		} catch {
			return {
				allowed: false,
				notice: `工单 ${ticket.id} 的项目工作区不可用；请修复工作区后再试，或让项目编排重新派工。`
			};
		}
		const ctx = getServerContext(server);
		if (current.worktree && current.branch) try {
			await worktree.verify(project.directory, current.worktree, current.branch);
		} catch {
			return {
				allowed: false,
				notice: `工单 ${ticket.id} 的工作树或分支已变化，不能继续执行；请让项目编排重新派工。`
			};
		}
		else if (current.branch !== "" || current.worktree) return {
			allowed: false,
			notice: `工单 ${ticket.id} 的执行环境不完整，不能继续执行；请让项目编排重新派工。`
		};
		if (stopped || signal.aborted || session.isArchived(id) || ctx.agents.get(id) !== agent || ctx.workingDirectory.get(agent.session) !== (current.worktree ?? project.directory)) return {
			allowed: false,
			notice: owner ? `工单 ${ticket.id} 的执行会话状态已变化，不能继续执行；请让项目编排重新派工后再试。` : void 0
		};
		const decision = await authorization.recheck(ticket.id, { dedupe: true });
		if (!decision.allowed) {
			await authorization.notifyDenied(ticket.id, decision);
			return {
				allowed: false,
				notice: owner ? authorizationDenialMessage(ticket.id, decision.reason) : void 0
			};
		}
		if (!await resumeWithPriority(id, (/* @__PURE__ */ new Date()).toISOString(), {
			priority: "human",
			direct: {
				current,
				project
			},
			allowOverCap: true
		})) {
			const latest = await db.worker.findById(id);
			const latestTicket = await db.ticket.findById(ticket.id);
			if (latest?.status !== "ended" && latestTicket && !closed(latestTicket)) return { allowed: true };
			return {
				allowed: false,
				notice: await directInputNotice(ticket, worker, identity.projectId)
			};
		}
		return { allowed: true };
	},
	async notifyDispatch(ticketId, input) {
		return queueDispatchNotice(await db.ticket.requireOpen(ticketId), input);
	},
	async queuePriority(ticketId) {
		if (await db.inbox.hasPendingHumanTrigger(ticketId)) return "human";
		const latestTrigger = await db.trigger.findLatestByTicket(ticketId);
		if (!latestTrigger || latestTrigger.human !== 1) return "background";
		const workers = await db.worker.listByTicket(ticketId);
		if (!workers.length) return "human";
		const latestWorker = [...workers].sort((left, right) => right.createdAt.localeCompare(left.createdAt) || right.id.localeCompare(left.id))[0];
		const cutoff = latestWorker.endedAt ?? latestWorker.createdAt;
		return latestTrigger.at > cutoff ? "human" : "background";
	},
	async resume(id, at = (/* @__PURE__ */ new Date()).toISOString(), options = {}) {
		return resumeWithPriority(id, at, options);
	},
	reconcile: singlet("worker:slots", async () => {
		return withSlotLock(async () => {
			const settings = await setting.load();
			for (const worker of await db.worker.listRunning()) {
				if (stopped) break;
				const ticket = await db.ticket.findById(worker.ticketId);
				if (!ticket) {
					await db.worker.end(worker.id, "stopped", (/* @__PURE__ */ new Date()).toISOString());
					continue;
				}
				if (closed(ticket)) {
					if (await session.lookup(worker.id)) await session.send(worker.id, `票 ${ticket.id} 已${ticket.status === "cancelled" ? "取消" : "完成"}，本次授权已收回：立即停手，不要再提交、推送或开 PR。`, "interrupt").catch(() => void 0);
					await db.worker.end(worker.id, "stopped", (/* @__PURE__ */ new Date()).toISOString());
					await archiveEndedWorkers(ticket.id);
					continue;
				}
				if (ticket.prState === "merged" || ticket.prState === "closed") {
					const now = (/* @__PURE__ */ new Date()).toISOString();
					await db.worker.end(worker.id, "stopped", now);
					await finishTicket(ticket.id, "done", now, now);
					continue;
				}
				if (ticket.paused) continue;
				const activity = await session.activity(worker.id).catch(() => null);
				if (!activity || activity.running || activity.background || activity.queued) continue;
				const started = worker.startedAt ? Date.parse(worker.startedAt) : NaN;
				if (Number.isFinite(started) && Date.now() - started < 12e4) continue;
				const last = await session.lastActivity(worker.id);
				if (last && Date.now() - last < 12e4) continue;
				const now = (/* @__PURE__ */ new Date()).toISOString();
				await db.worker.end(worker.id, worker.reportState === "ready" ? "completed" : "stopped", now);
				if (worker.reportState === "ready") await settleReady(ticket, now);
				else await db.ticket.setOpenStatus(ticket.id, "idle", now);
			}
			for (const queued of await db.ticket.listFiltered({ status: "queued" })) {
				if (stopped) break;
				await remindMissedDispatch(queued);
			}
			let counts = countWorkerSlots(await db.worker.listRunning());
			const queueable = /* @__PURE__ */ new Map();
			for (const worker of await db.worker.listQueued()) queueable.set(worker.id, worker);
			const rotated = /* @__PURE__ */ new Set();
			for (const worker of queueable.values()) {
				if (stopped) break;
				const current = await db.worker.findById(worker.id);
				if (!current || current.status !== "queued") continue;
				const priority = normalizeWorkerPriority(current.priority);
				const ticket = await db.ticket.findById(worker.ticketId);
				if (!ticket || closed(ticket)) {
					await db.worker.end(worker.id, "stopped", (/* @__PURE__ */ new Date()).toISOString());
					continue;
				}
				if (ticket.prState === "merged" || ticket.prState === "closed") {
					const now = (/* @__PURE__ */ new Date()).toISOString();
					await db.worker.end(worker.id, "stopped", now);
					await finishTicket(ticket.id, "done", now, now);
					continue;
				}
				if (ticket.paused) continue;
				if (await blockedByDependency(ticket.id)) continue;
				if ((await db.inbox.listByTicket(ticket.id)).some((message) => isOpenAsk(message) && message.workerId === worker.id)) continue;
				if (!canStartWorker(priority, counts, settings) && !(priority === "human" && counts.backgroundRunning > 0)) continue;
				const decision = await authorization.recheck(ticket.id, { dedupe: true });
				if (!decision.allowed) {
					await authorization.notifyDenied(ticket.id, decision);
					continue;
				}
				const project = await db.project.findById(ticket.projectId);
				if (!project) {
					await db.ticket.setPrepareError(ticket.id, "project_not_found", (/* @__PURE__ */ new Date()).toISOString());
					continue;
				}
				const direct = worker.branch === "";
				if (direct && await db.worker.projectCheckoutBusy(project.id, worker.id)) continue;
				if (!canStartWorker(priority, counts, settings)) {
					if (priority === "human" && counts.backgroundRunning > 0 && await yieldBackgroundSlot()) counts = countWorkerSlots(await db.worker.listRunning());
					if (!canStartWorker(priority, counts, settings)) continue;
				}
				let started = false;
				let createdSession = false;
				try {
					const workspace = await session.workerWorkspace(project);
					if (!project.enabled) continue;
					const existing = await session.resolve(worker.id);
					if (!existing) {
						if (session.isArchived(worker.id)) {
							if (worker.worktree) await worktree.waitForCleanup(SessionId(worker.id));
							throw new Error("session_identity_conflict");
						}
						await session.create("worker", {
							sessionId: worker.id,
							ticketId: ticket.id,
							projectId: project.id
						});
						createdSession = true;
						if (stopped) throw new Error("worker_stopped");
					}
					const agent = await session.activate(worker.id);
					if (!workspace.sessionIds.includes(agent.session.id)) throw new Error("worker_workspace_conflict");
					if (!direct && worker.worktree && worker.branch) await worktree.resume(agent, project.directory, worker.worktree, worker.branch, true);
					else if (!direct) {
						const created = await worktree.create(agent, worker.branch ?? worktreeBranch(ticket.title, ticket.id));
						await db.worker.update(worker.id, {
							branch: created.branch,
							worktree: created.worktree
						});
					}
					if (stopped) throw new Error("worker_stopped");
					const threads = await db.ticketThread.listByTicket(ticket.id);
					const sources = await Promise.all(threads.map(async (link) => {
						const [thread, latest] = await Promise.all([db.thread.findById(link.threadId), db.trigger.findLatestByThread(link.threadId)]);
						return {
							threadId: link.threadId,
							thread,
							latest
						};
					}));
					const dispatched = Boolean(existing) && await session.dispatched(worker.id);
					const prompt = formatWorkerDispatchPrompt({
						ticket,
						worktree: !direct,
						settings,
						sources,
						dispatched,
						recoveryNote: worker.recoveryNote,
						resumeNote: RESUME_NOTE
					}, await references.load());
					const now = (/* @__PURE__ */ new Date()).toISOString();
					if (!await db.worker.start(worker.id, now)) continue;
					await db.ticket.start(ticket.id, now, now);
					counts = priority === "human" ? {
						...counts,
						humanRunning: counts.humanRunning + 1
					} : {
						...counts,
						backgroundRunning: counts.backgroundRunning + 1
					};
					started = true;
					await session.send(worker.id, prompt, "queue", `supermesh:worker:${worker.id}:${randomUUID()}`);
				} catch (error) {
					const reason = error instanceof Error ? error.message : String(error);
					const now = (/* @__PURE__ */ new Date()).toISOString();
					if (reason === "unknown_session" || reason === "session_identity_conflict") {
						if (started) counts = priority === "human" ? {
							...counts,
							humanRunning: Math.max(0, counts.humanRunning - 1)
						} : {
							...counts,
							backgroundRunning: Math.max(0, counts.backgroundRunning - 1)
						};
						await db.worker.end(worker.id, "stopped", now);
						const replacement = await db.worker.queue(ticket.id, ticket.projectId, worker.branch ?? void 0, true, priority).catch(() => void 0);
						if (replacement && !rotated.has(ticket.id)) {
							rotated.add(ticket.id);
							queueable.set(replacement.id, replacement);
						}
						if (stopped) break;
						continue;
					}
					if (started) {
						await session.stop(worker.id).catch(() => void 0);
						counts = priority === "human" ? {
							...counts,
							humanRunning: Math.max(0, counts.humanRunning - 1)
						} : {
							...counts,
							backgroundRunning: Math.max(0, counts.backgroundRunning - 1)
						};
					}
					if (createdSession ? !await session.dispatched(worker.id).catch(() => true) : !started && !await session.dispatched(worker.id).catch(() => true)) await archive.session(worker.id, { force: true }).catch(() => void 0);
					await db.worker.end(worker.id, "failed", now);
					const latest = await db.ticket.findById(ticket.id);
					if (latest && latest.prState === "merged" && !closed(latest)) await finishTicket(latest.id, "done", now, now);
					else if (await db.ticket.setOpenStatus(ticket.id, "queued", now)) await db.ticket.setPrepareError(ticket.id, reason, now);
					await notifyDispatchFailure(ticket.id, reason, now);
					if (stopped) break;
				}
			}
		});
	}),
	reconcileBackground: singlet("worker:background", async () => {
		const now = (/* @__PURE__ */ new Date()).toISOString();
		for (const worker of await db.worker.listRunning()) {
			if (stopped) break;
			if (!worker.backgroundUntil) continue;
			const ticket = await db.ticket.findById(worker.ticketId);
			if (!ticket || closed(ticket) || ticket.paused || session.isArchived(worker.id)) continue;
			const activity = await session.activity(worker.id);
			const expired = worker.backgroundUntil <= now;
			if (!expired && (activity.running || activity.background || activity.queued)) continue;
			if (expired) await session.stop(worker.id);
			await finish(worker, expired ? "stopped" : void 0);
		}
	}),
	archiveSessions: archiveEndedWorkers,
	cancel: singlet((ticketId) => `worker:cancel:${ticketId}`, async (ticketId) => {
		const now = (/* @__PURE__ */ new Date()).toISOString();
		for (const current of await db.worker.listByTicket(ticketId)) {
			if (current.status === "ended") continue;
			await session.stop(current.id).catch(() => void 0);
			await db.worker.end(current.id, "stopped", now);
		}
	}),
	/** 事实结单的兜底：改动请求已经合并 / 关闭的票不再需要 Worker，直接收掉。 */
	rescue: singlet("worker:rescue", async () => {
		for (const ticket of await db.ticket.listOpen()) {
			if (stopped) break;
			if (ticket.status !== "idle" || ticket.prState !== "merged" && ticket.prState !== "closed") continue;
			const now = (/* @__PURE__ */ new Date()).toISOString();
			await finishTicket(ticket.id, "done", now, now);
		}
	}),
	recover: singlet("worker:recovery", async () => {
		for (const previous of await db.worker.listFailedRestores()) {
			if (stopped) break;
			try {
				await restoreInterruptedWorker(previous);
			} catch (error) {
				getServerContext(server).logger.warn("supermesh: cannot verify interrupted worker %s: %s", previous.id, error instanceof Error ? error.message : String(error));
			}
		}
		for (const worker of await db.worker.listRunning()) {
			if (stopped) break;
			const ticket = await db.ticket.findById(worker.ticketId);
			if (!ticket) continue;
			if (closed(ticket)) {
				if (await session.lookup(worker.id)) await session.stop(worker.id);
				await db.worker.end(worker.id, "stopped", (/* @__PURE__ */ new Date()).toISOString());
				await archiveEndedWorkers(ticket.id);
				continue;
			}
			if (ticket.paused) continue;
			try {
				const project = await db.project.findById(ticket.projectId);
				if (ticket.prState === "merged" || ticket.prState === "closed") {
					await db.worker.end(worker.id, "stopped", (/* @__PURE__ */ new Date()).toISOString());
					await finishTicket(ticket.id, "done", (/* @__PURE__ */ new Date()).toISOString(), (/* @__PURE__ */ new Date()).toISOString());
					continue;
				}
				if (session.isArchived(worker.id)) {
					await db.worker.end(worker.id, "stopped", (/* @__PURE__ */ new Date()).toISOString());
					continue;
				}
				if (!project) throw new Error("project_not_found");
				const workspace = await session.workerWorkspace(project);
				if (!project.enabled) continue;
				if (!await session.resolve(worker.id)) throw new Error("worker_session_unavailable");
				const decision = await authorization.recheck(ticket.id, { dedupe: true });
				if (!decision.allowed) {
					const endedAt = (/* @__PURE__ */ new Date()).toISOString();
					await db.worker.end(worker.id, "stopped", endedAt);
					await db.ticket.setOpenStatus(ticket.id, "idle", endedAt);
					await authorization.notifyDenied(ticket.id, decision);
					continue;
				}
				if (!await session.dispatched(worker.id)) {
					await db.worker.requeue(worker.id);
					continue;
				}
				const last = (await session.history(worker.id)).events.findLast((event) => event.type === "turn/end" || event.type === "turn/start");
				if (last?.type === "turn/end" && last.data.reason.kind === "aborted" && last.data.reason.reason.kind !== "disposed") {
					await db.worker.end(worker.id, "stopped", (/* @__PURE__ */ new Date()).toISOString());
					await db.ticket.setOpenStatus(ticket.id, "idle", (/* @__PURE__ */ new Date()).toISOString());
					continue;
				}
				if ((await db.inbox.listByTicket(ticket.id)).some((message) => isOpenAsk(message) && message.workerId === worker.id)) continue;
				if (!workspace.sessionIds.includes(SessionId(worker.id))) throw new Error("worker_workspace_conflict");
				const agent = await session.activate(worker.id);
				if (worker.worktree && worker.branch) await worktree.resume(agent, project.directory, worker.worktree, worker.branch);
				const activity = await session.activity(worker.id);
				if (activity.background && !worker.backgroundUntil) {
					const settings = await setting.load();
					await db.worker.setBackgroundUntil(worker.id, new Date(Date.now() + Math.min(30, settings.backgroundLimitMinutes) * 6e4).toISOString());
				}
				if (activity.background) continue;
				if (worker.backgroundUntil) await db.worker.setBackgroundUntil(worker.id, null);
				if (activity.running || stopped) continue;
				const latest = await db.ticket.findById(ticket.id);
				if (!latest || latest.paused || closed(latest) || latest.prState === "closed" || latest.prState === "merged" || (await db.worker.findById(worker.id))?.status !== "running" || session.isArchived(worker.id)) continue;
				const note = "运行已恢复。先检查目录、git 历史与渠道的当前事实，再决定是否重做外部动作；不要重复开 PR 或发布评论。";
				await session.send(worker.id, note, "recover", `supermesh:recovery:${worker.id}:${recoveryId}`);
				if (latest.prepareError) await db.ticket.setPrepareError(ticket.id, null, (/* @__PURE__ */ new Date()).toISOString());
				await db.worker.setRecoveryNote(worker.id, note);
			} catch (error) {
				if (stopped) break;
				const now = (/* @__PURE__ */ new Date()).toISOString();
				const latest = await db.ticket.findById(ticket.id);
				if (latest && (closed(latest) || latest.prState === "merged")) {
					if (latest.prState === "merged" && !closed(latest)) await finishTicket(latest.id, "done", now, now);
					await db.worker.end(worker.id, "stopped", now);
					continue;
				}
				const current = await db.worker.findById(worker.id);
				if (!current || current.status !== "running" || !latest || closed(latest)) continue;
				await db.ticket.setPrepareError(ticket.id, error instanceof Error ? error.message : String(error), now, { workerId: worker.id });
			}
		}
		const staleTickets = /* @__PURE__ */ new Set();
		for (const worker of await db.worker.listEndedWorktrees()) {
			if (stopped) break;
			const ticket = await db.ticket.findById(worker.ticketId);
			if (ticket && closed(ticket)) staleTickets.add(ticket.id);
		}
		for (const ticketId of staleTickets) await archiveEndedWorkers(ticketId);
	}),
	observe: singlet((source) => `worker:event:${source.id}`, async (source, event) => {
		if (!observing || stopped || event.type !== "turn/end") return;
		if (event.data.reason.kind === "interrupted" || event.data.reason.kind === "aborted" && event.data.reason.reason.kind === "disposed") return;
		const previous = eventQueues.get(source.id) ?? Promise.resolve();
		const action = () => stopped ? Promise.resolve() : (async () => {
			if (event.data.reason.kind === "aborted" && event.data.reason.reason.kind === "hook" && event.data.reason.reason.reason === "supermesh_cancel") return;
			const identity = await session.resolve(source.id);
			if (!identity || identity.role !== "worker" || !identity.workerId) return;
			const current = await db.worker.findById(identity.workerId);
			if (!current || current.status !== "running") return;
			const activity = await session.activity(current.id);
			if (activity.background) {
				const settings = await setting.load();
				if (!current.backgroundUntil) await db.worker.setBackgroundUntil(current.id, new Date(Date.now() + Math.min(30, settings.backgroundLimitMinutes) * 6e4).toISOString());
				return;
			}
			if (activity.running || activity.queued) return;
			await finish(current, event.data.reason.kind === "error" ? "failed" : event.data.reason.kind === "aborted" ? "stopped" : void 0);
		})();
		const current = previous.then(action, action).finally(() => {
			if (eventQueues.get(source.id) === current) eventQueues.delete(source.id);
		});
		eventQueues.set(source.id, current);
		return current;
	})
});
/**
* 报 ready 的落点：票归属某个变更请求就等人审，没有就是正常完成。
* 没有 PR 可审的票不该停在 review，也不该退回 idle 等一个永远不会来的触发。
*/
async function settleReady(ticket, now) {
	if (await db.ticket.hasPullRequest(ticket.id)) await db.ticket.setOpenStatus(ticket.id, "review", now);
	else await finishTicket(ticket.id, "completed", now, now);
}
async function restoreInterruptedWorker(previous) {
	const { id, ticketId, branch, worktree: target, endedAt } = previous;
	if (!branch || !target || !endedAt || session.isArchived(id) || await blockedByDependency(ticketId)) return;
	const identity = await session.resolve(id);
	if (identity?.role !== "worker" || identity.workerId !== id || identity.ticketId !== ticketId || !identity.projectId) return;
	const project = await db.project.findById(identity.projectId);
	if (!project?.enabled || !(await session.workerWorkspace(project)).sessionIds.includes(SessionId(id))) return;
	if (!await session.dispatched(id)) return;
	await worktree.verify(project.directory, target, branch);
	const { events } = await session.history(id);
	const last = events.findLast((event) => event.type === "turn/end" || event.type === "turn/start");
	if (last?.type !== "turn/end" || !(last.time <= Date.parse(endedAt))) return;
	const reason = last.data.reason;
	if (reason.kind !== "interrupted" && !(reason.kind === "aborted" && reason.reason.kind === "disposed")) return;
	const activity = await session.activity(id);
	if (activity.running || activity.background || activity.queued || stopped || session.isArchived(id)) return;
	const decision = await authorization.recheck(ticketId, { dedupe: true });
	if (!decision.allowed) {
		await authorization.notifyDenied(ticketId, decision);
		return;
	}
	await db.worker.claimFailedRestore(previous, project.id);
}
async function blockedByDependency(ticketId) {
	const links = await db.ticketLink.listDependsOn(ticketId);
	if (!links.length) return false;
	for (const link of links) {
		const related = await db.ticket.findById(link.relatedId);
		if (!related || closed(related)) continue;
		return true;
	}
	return false;
}
async function directInputNotice(ticket, worker, projectId) {
	if (!(await db.project.findById(projectId))?.enabled) return `项目未启用，Worker 不能继续执行工单 ${ticket.id}；请先启用项目再重新发送消息。`;
	if (ticket.paused) return `工单 ${ticket.id} 已暂停，Worker 不能开始这一轮；请先在工单面板解除暂停，再重新发送消息。`;
	if (ticket.prState === "merged" || ticket.prState === "closed") return `工单 ${ticket.id} 的变更请求已${ticket.prState === "merged" ? "合并" : "关闭"}，Worker 不能继续执行；请等待工单结单，或让项目编排新建工单。`;
	if (ticket.status !== "idle" && ticket.status !== "review") return `工单 ${ticket.id} 当前状态为 ${ticket.status}，不能直接续跑；请等待当前调度完成，或让项目编排重新派工。`;
	if (ticket.prepareError) return `工单 ${ticket.id} 准备失败（${ticket.prepareError}），Worker 不能继续执行；请让项目编排重新派工。`;
	if (await blockedByDependency(ticket.id)) return `工单 ${ticket.id} 有未完成的前置依赖，暂不能继续执行；请等待依赖完成后再试。`;
	const workers = await db.worker.listByTicket(ticket.id);
	const latest = workers.reduce((current, row) => {
		if (!current) return row;
		const order = current.createdAt.localeCompare(row.createdAt);
		return order < 0 || order === 0 && current.id.localeCompare(row.id) < 0 ? row : current;
	}, void 0);
	if (latest && latest.id !== worker.id) return `这个执行会话已被新的 Worker（${latest.id}）取代，不能继续执行；请使用最新执行会话或让项目编排重新派工。`;
	if (workers.some((row) => row.status !== "ended" && row.id !== worker.id) || worker.worktree && await db.worker.hasActiveWorktree(worker.worktree, worker.id)) return `工单 ${ticket.id} 已有其他 Worker 在执行或排队，不能重复开始这一轮；请等待当前执行结束。`;
	return `工单 ${ticket.id} 当前执行状态不允许直接续跑；请让项目编排重新派工，或稍后重试。`;
}
/**
* 票进终态时通知它所属的 supervisor。
* 不要求两票之间有 depends —— 跨项目协调里 supervisor 往往靠「这张做完了」才能派下一张，
* 漏掉这条通知，整条链路就停在原地，票却不报错。
*/
/** 结单并通知相关方：所有终态路径都必须经过这里，否则 supervisor 收不到「这张做完了」。 */
async function finishTicket(id, status, endedAt, updatedAt) {
	await db.ticket.finish(id, status, endedAt, updatedAt);
	await archiveEndedWorkers(id);
	await notifySupervisor(id);
}
async function notifySupervisor(ticketId) {
	const ticket = await db.ticket.findById(ticketId);
	if (!ticket || !closed(ticket)) return;
	for (const link of await db.supervisorTicket.listByTicket(ticketId)) {
		const supervisor = await db.supervisor.findById(link.supervisorId);
		if (!supervisor || supervisor.status !== "active") continue;
		await db.inbox.enqueue({
			id: `supervisor:${link.supervisorId}:ticket:${ticketId}:${ticket.status}`,
			type: "supervisor",
			origin: "system",
			kind: "notice",
			supervisorId: link.supervisorId,
			message: `${ticketId} ${ticket.status === "cancelled" ? "已取消" : "已完成"}：${ticket.title}`,
			title: ticket.title
		}).catch(() => void 0);
	}
}
function isDispatchNotice(row) {
	return row.type === "manager" && row.kind === "ticket" && row.ticketId !== null && row.threadId === null && row.workerId === null && (row.origin === "orchestrator" || row.origin === "supervisor" || row.origin === "system");
}
async function findDispatchNotice(ticketId) {
	const rows = (await db.inbox.listByTicket(ticketId)).filter(isDispatchNotice);
	return rows.find((row) => row.status !== "done") ?? rows[0];
}
async function queueDispatchNotice(ticket, input) {
	const payload = {
		origin: input.origin,
		projectId: ticket.projectId,
		supervisorId: input.supervisorId ?? null,
		ticketId: ticket.id,
		title: ticket.title,
		message: input.message ?? ticket.title
	};
	const existing = await findDispatchNotice(ticket.id);
	if (!existing) return db.inbox.enqueue({
		id: dispatchNoticeId(ticket.id),
		type: "manager",
		kind: "ticket",
		...payload
	});
	if (existing.status !== "done") {
		const updated = await db.inbox.rewriteTicketNotice(existing.id, payload);
		if (!updated) throw new Error("dispatch_notice_missing");
		return updated;
	}
	return db.inbox.enqueue({
		type: "manager",
		kind: "ticket",
		...payload
	});
}
async function remindMissedDispatch(ticket) {
	if (ticket.paused || ticket.prepareError || ticket.prState === "merged" || ticket.prState === "closed") return;
	const queuedAt = Math.min(Date.parse(ticket.createdAt), Date.parse(ticket.updatedAt));
	if (!Number.isFinite(queuedAt) || Date.now() - queuedAt < DISPATCH_REMINDER_DELAY_MS) return;
	if (await findDispatchNotice(ticket.id)) return;
	if (await blockedByDependency(ticket.id)) return;
	if ((await db.worker.listByTicket(ticket.id)).length) return;
	const project = await db.project.findById(ticket.projectId);
	if (!project?.enabled) return;
	await db.inbox.enqueue({
		id: dispatchNoticeId(ticket.id),
		type: "manager",
		projectId: project.id,
		origin: "system",
		kind: "ticket",
		ticketId: ticket.id,
		title: ticket.title,
		message: `${ticket.id} 可以派工：没有未完成的前置依赖。用 create_worker 开工。`
	});
}
/** 派工失败必须让编排看见原因：票退回 queued 后不会自动重试，只能由它显式重派。 */
async function notifyDispatchFailure(ticketId, reason, at) {
	const ticket = await db.ticket.findById(ticketId);
	if (!ticket || closed(ticket)) return;
	await db.inbox.enqueue({
		id: `supermesh:dispatch-failed:${ticket.id}:${at}`,
		type: "manager",
		projectId: ticket.projectId,
		origin: "system",
		kind: "notice",
		ticketId: ticket.id,
		title: ticket.title,
		message: `${ticket.id} 派工失败：${reason}。票已退回 queued；用 create_worker 重新派工。`
	}).catch(() => void 0);
}
async function deferWhileWaiting(current) {
	const ticket = await db.ticket.findById(current.ticketId);
	if (!ticket || closed(ticket)) return;
	const now = (/* @__PURE__ */ new Date()).toISOString();
	await db.worker.end(current.id, "completed", now);
	if (ticket.prState === "merged") await finishTicket(ticket.id, "done", now, now);
	else await db.ticket.setOpenStatus(ticket.id, "idle", now);
	await notifyRouter(current);
}
function settlementSummary(name, stopReason) {
	const subject = `Worker ${name}`;
	if (stopReason === "completed") return `${subject} finished. It cannot receive follow-up messages.`;
	if (stopReason === "aborted") return `${subject} was stopped before it finished.`;
	return `${subject} failed before it finished.`;
}
/** 官方结算只带子级最后一条非空 assistant 消息；没有正文时用流式拼接兜底。 */
async function closingText(id) {
	const { events } = await session.history(id);
	let message = [];
	let streamed = "";
	for (const event of events) if (event.type === "assistant/message") {
		const content = event.data.message.content;
		if (content.length > 0) message = content.flatMap((part) => part.type === "text" && part.text.length > 0 ? [part.text] : []);
		streamed += joinAssistantStreamText(event.data.stream);
	} else if (event.type === "assistant/attempt") streamed += joinAssistantStreamText(event.data.stream);
	return message.length ? message : streamed ? [streamed] : [];
}
/**
* Worker 是独立根会话，不在官方 subagent 树里，拿不到官方的结算通知。
* 结算落成项目编排的一条邮件：会话里只留紧凑通知，收尾文本由 read_mailbox 取。
*/
async function notifyRouter(current, reason) {
	try {
		const ticket = await db.ticket.findById(current.ticketId);
		if (!ticket) return;
		const project = await db.project.findById(ticket.projectId);
		if (!project?.enabled) return;
		const stopReason = reason === "failed" ? "error" : reason === "stopped" ? "aborted" : "completed";
		const summary = settlementSummary(ticket.id, stopReason);
		const closing = await closingText(current.id);
		const settledAt = (await db.worker.findById(current.id))?.endedAt ?? (/* @__PURE__ */ new Date()).toISOString();
		await db.inbox.enqueue({
			id: `supermesh:settlement:${current.id}:${settledAt}`,
			type: "manager",
			projectId: project.id,
			origin: "worker",
			kind: "notice",
			ticketId: ticket.id,
			workerId: current.id,
			title: summary,
			message: [summary, ...closing.length === 0 ? ["It left no closing message."] : ["Its closing message:", ...closing]].join(String.fromCharCode(10))
		});
		const existing = project.orchestratorSessionId;
		const id = existing && await session.resolve(existing).then(Boolean, () => false) ? existing : await session.create("manager", { projectId: project.id });
		await inbox.notify(await session.activate(id));
	} catch (error) {
		getServerContext(server).logger.warn("supermesh: worker %s settlement notice failed: %s", current.id, error instanceof Error ? error.message : String(error));
	}
}
// src/channel/_shared/thread.ts
/**
* 记录话题。采集侧已经知道仓库属于哪个项目时一并写入归属，触发邮件就不必让主编排拿仓库名去猜；
* 分诊结论仍然是 pending，投递路由不变。
*/
async function recordThread(input) {
	const existing = await db.thread.findByRef(input.channel, input.refId);
	const row = await db.thread.record({
		id: existing?.id ?? `${input.channel}:${input.refId}`,
		channelId: input.channel,
		refId: input.refId,
		kind: input.kind,
		title: input.title,
		url: input.url,
		createdAt: input.createdAt,
		updatedAt: input.updatedAt,
		projectId: input.projectId ?? null,
		triage: "pending",
		triagedAt: null
	});
	if (row.projectId || !input.projectId) return row;
	await db.thread.bindProject(row.id, input.projectId);
	return await db.thread.findById(row.id);
}
/** 同一仓库下已经记录、但还没有归属的话题补上项目；只写 projectId，不动分诊结论。 */
async function bindThreads(input) {
	for (const thread of await db.thread.listUnbound(input.channel)) {
		if (!thread.refId.startsWith(input.refPrefix)) continue;
		await db.thread.bindProject(thread.id, input.projectId);
	}
}
/** 结单话题；合并时顺带关闭同一项目下已结单票关联的 issue。 */
async function closeThread(input) {
	const ended = await db.ticket.closeThread(input.thread.id, input.outcome, input.at);
	for (const ticketId of ended) await worker.archiveSessions(ticketId);
	if (input.outcome !== "merged" || !ended.length) return;
	for (const source of await db.thread.listByChannel(input.channel)) {
		if (source.kind !== "issue" || source.projectId !== input.projectId || !source.url) continue;
		if (!(await db.ticketThread.listTicketIds(source.id)).some((id) => ended.includes(id))) continue;
		await input.closeIssue(source.url).catch(() => void 0);
	}
}
// src/channel/chat/approval.ts
const APPROVAL_KEY_PREFIX = "approval:";
const GRANT_KEY_PREFIX = "approval_grant:";
const APPROVE_KEYWORDS = /^(?:同意|允许(?:建单)?|确认(?:建单)?|批准(?:建单)?|建单|approve|approved|yes)$/i;
const REJECT_KEYWORDS = /^(?:拒绝|不同意|不允许|忽略|取消|不建单|reject|rejected|ignore|ignored|cancel|no)$/i;
const deciding = /* @__PURE__ */ new Map();
function parseStoredApproval(raw) {
	try {
		const parsed = JSON.parse(raw);
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return void 0;
		const obj = parsed;
		if (typeof obj.askId !== "string" || typeof obj.channelId !== "string" || !isChatChannelId(obj.channelId) || typeof obj.threadId !== "string" || typeof obj.triggerId !== "string" || typeof obj.question !== "string" || obj.status !== "pending" && obj.status !== "approved" && obj.status !== "rejected" || typeof obj.createdAt !== "string") return;
		return parsed;
	} catch {
		return;
	}
}
function classifyDecisionKeyword(value) {
	const cleaned = value.trim().replace(/^(?:@\S+\s+)+/, "").replace(/[。.!！,，~～]+$/g, "").trim();
	if (!cleaned) return void 0;
	if (APPROVE_KEYWORDS.test(cleaned)) return "approve";
	if (REJECT_KEYWORDS.test(cleaned)) return "reject";
}
function parseApprovalTextReply(body) {
	for (const rawLine of answerLines(body)) {
		const line = rawLine.trim().replace(/^(?:@\S+\s+)+/, "").trim();
		if (!line) continue;
		if (/^answer(?:[ \t[:：]|$)/i.test(line)) {
			const rest = line.slice(6).trim();
			if (rest.startsWith("[")) {
				const closeBracket = rest.indexOf("]");
				if (closeBracket > 1) {
					const askId = rest.slice(1, closeBracket).trim();
					const afterBracket = rest.slice(closeBracket + 1).trim();
					if (/^[\w:-]+$/.test(askId) && (afterBracket.startsWith(":") || afterBracket.startsWith("："))) {
						const answerText = afterBracket.slice(1).trim();
						if (answerText) return {
							decision: classifyDecisionKeyword(answerText),
							askId,
							answerText,
							isExplicitAnswerCommand: true
						};
					}
				}
			}
			if (!rest.startsWith(":") && !rest.startsWith("：")) {
				const colonIdx = rest.indexOf(":");
				const fullWidthColonIdx = rest.indexOf("：");
				const sepIdx = colonIdx > 0 && fullWidthColonIdx > 0 ? Math.min(colonIdx, fullWidthColonIdx) : colonIdx > 0 ? colonIdx : fullWidthColonIdx;
				if (sepIdx >= 4) {
					const candidate = rest.slice(0, sepIdx).trim();
					const answerText = rest.slice(sepIdx + 1).trim();
					if (/^[\w-]+(?::[\w-]+)*$/.test(candidate) && answerText) return {
						decision: classifyDecisionKeyword(answerText),
						askId: candidate,
						answerText,
						isExplicitAnswerCommand: true
					};
				}
			}
			const anonymous = (rest.startsWith(":") || rest.startsWith("：") ? rest.slice(1) : rest).trim();
			if (anonymous) return {
				decision: classifyDecisionKeyword(anonymous),
				answerText: anonymous,
				isExplicitAnswerCommand: true
			};
			continue;
		}
		const decision = classifyDecisionKeyword(line);
		if (decision) return {
			decision,
			answerText: line,
			isExplicitAnswerCommand: false
		};
	}
	return null;
}
async function normalizeAndValidateTicketApproval(params) {
	const title = params.approval.title?.trim() ?? "";
	const projectId = params.approval.projectId?.trim() || void 0;
	const summary = params.approval.summary?.trim() || void 0;
	if (!params.trigger || !params.thread || params.thread.kind !== "chat" || !isChatChannelId(params.thread.channelId)) throw new Error("附带 approval 发起建单确认时，必须提供聊天渠道触发的 triggerId");
	if (!title) throw new Error("approval.title 不能为空，请写清拟创建的工单标题");
	if (projectId && !await db.project.findById(projectId)) throw new Error(`approval.projectId "${projectId}" 不存在，请通过 ${params.thread.channelId === "ds-bot" && params.thread.id.startsWith("ds-bot:group:") ? "read_channel 的 meta 视图" : "read_mailbox"} 核对可用项目 ID`);
	return {
		title,
		...projectId ? { projectId } : {},
		...summary ? { summary } : {}
	};
}
async function registerTicketApproval(input) {
	const existing = await lookupTicketApproval(input.askId, input.channelId);
	if (existing) return existing;
	const createdAt = input.createdAt ?? now();
	const resolvedScope = extractChatScopeAndId(input.channelId, input.threadId);
	const summary = {
		askId: input.askId,
		channelId: input.channelId,
		threadId: input.threadId,
		triggerId: input.triggerId,
		chatId: input.chatId ?? resolvedScope.chatId,
		question: input.question,
		...input.payload?.title?.trim() ? { title: input.payload.title.trim() } : {},
		...input.payload?.projectId?.trim() ? { projectId: input.payload.projectId.trim() } : {},
		...input.payload?.summary?.trim() ? { summary: input.payload.summary.trim() } : {},
		status: "pending",
		createdAt
	};
	await db.sourceState.set(input.channelId, `${APPROVAL_KEY_PREFIX}${input.askId}`, JSON.stringify(summary), createdAt);
	return summary;
}
async function attachApprovalRemoteMessage(channelId, askId, remoteMessageId) {
	const current = await lookupTicketApproval(askId, channelId);
	if (!current) return;
	const updated = {
		...current,
		remoteMessageId
	};
	await db.sourceState.set(channelId, `${APPROVAL_KEY_PREFIX}${askId}`, JSON.stringify(updated), now());
}
async function lookupTicketApproval(askId, channelId) {
	if (!askId.trim()) return void 0;
	const key = `${APPROVAL_KEY_PREFIX}${askId.trim()}`;
	if (channelId) {
		const row = await db.sourceState.find(channelId, key);
		return row ? parseStoredApproval(row.value) : void 0;
	}
	const matches = await db.sourceState.listBySuffix(askId.trim());
	for (const row of matches) {
		if (row.name !== key || !isChatChannelId(row.channelId)) continue;
		const parsed = parseStoredApproval(row.value);
		if (parsed) return parsed;
	}
}
async function listPendingApprovals(channelId) {
	const channels = channelId ? [channelId] : listChatChannelIds();
	const pending = [];
	for (const ch of channels) {
		const rows = await db.sourceState.listByChannel(ch);
		for (const row of rows) {
			if (!row.name.startsWith(APPROVAL_KEY_PREFIX)) continue;
			const summary = parseStoredApproval(row.value);
			if (!summary || summary.status !== "pending") continue;
			const ask = await db.inbox.findById(summary.askId);
			if (!ask || !isOpenAsk(ask)) continue;
			pending.push(summary);
		}
	}
	return pending.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
function grantCandidateKeys(target) {
	if (typeof target === "string") {
		const trimmed = target.trim();
		return trimmed ? [`${GRANT_KEY_PREFIX}${trimmed}`] : [];
	}
	const ids = /* @__PURE__ */ new Set();
	if (target.triggerId?.trim()) ids.add(target.triggerId.trim());
	if (target.threadId?.trim()) ids.add(target.threadId.trim());
	if (target.threadIds) {
		for (const id of target.threadIds) if (id.trim()) ids.add(id.trim());
	}
	return [...ids].map((id) => `${GRANT_KEY_PREFIX}${id}`);
}
function parseGrant(raw) {
	try {
		const parsed = JSON.parse(raw);
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return void 0;
		const obj = parsed;
		if (typeof obj.triggerId !== "string" || typeof obj.threadId !== "string" || typeof obj.askId !== "string") return void 0;
		return parsed;
	} catch {
		return;
	}
}
async function matchesGrant(channelId, target, value) {
	if (channelId !== "ds-bot" || typeof target === "string" || !target.threadId?.startsWith("ds-bot:group:") || !target.projectId) return true;
	const grant = parseGrant(value);
	if (!grant || grant.triggerId !== target.triggerId || grant.threadId !== target.threadId) return false;
	const approval = await lookupTicketApproval(grant.askId, channelId);
	return approval?.status === "approved" && approval.projectId === target.projectId && approval.triggerId === grant.triggerId && approval.threadId === grant.threadId;
}
async function findTicketApprovalGrant(channelId, target) {
	for (const key of grantCandidateKeys(target)) {
		const row = await db.sourceState.find(channelId, key);
		if (row && await matchesGrant(channelId, target, row.value)) return parseGrant(row.value);
	}
}
async function hasTicketApprovalGrant(channelId, target) {
	return Boolean(await findTicketApprovalGrant(channelId, target));
}
async function consumeTicketApprovalGrant(channelId, target) {
	const keys = grantCandidateKeys(target);
	let consumed = false;
	for (const key of keys) {
		const row = await db.sourceState.find(channelId, key);
		if (!row || !await matchesGrant(channelId, target, row.value)) continue;
		consumed = true;
		const grant = parseGrant(row.value);
		await db.sourceState.remove(channelId, key);
		if (!grant) continue;
		for (const alias of grantCandidateKeys(grant)) {
			if (alias === key) continue;
			if (channelId === "ds-bot" && grant.threadId.startsWith("ds-bot:group:")) {
				if ((await db.sourceState.find(channelId, alias))?.value !== row.value) continue;
			}
			await db.sourceState.remove(channelId, alias);
		}
	}
	return consumed;
}
async function writeApprovalGrant(summary, decidedBy, origin, decidedAt, actorId) {
	const grant = {
		askId: summary.askId,
		channelId: summary.channelId,
		triggerId: summary.triggerId,
		threadId: summary.threadId,
		approvedBy: decidedBy,
		approvedActorId: actorId ?? (origin === "web" ? "web" : void 0),
		approvedOrigin: origin,
		approvedAt: decidedAt
	};
	const serialized = JSON.stringify(grant);
	await db.sourceState.set(summary.channelId, `${GRANT_KEY_PREFIX}${summary.triggerId}`, serialized, decidedAt);
	await db.sourceState.set(summary.channelId, `${GRANT_KEY_PREFIX}${summary.threadId}`, serialized, decidedAt);
}
async function decideTicketApproval(input) {
	const key = input.askId.trim();
	if (!key) return {
		ok: false,
		status: "not_found",
		reason: "approval_not_found"
	};
	const task = (deciding.get(key) ?? Promise.resolve()).then(async () => {
		const summary = await lookupTicketApproval(key, input.channelId);
		if (!summary) return {
			ok: false,
			status: "not_found",
			reason: "approval_not_found"
		};
		if (input.origin === "channel" && isMeshBotSender$1(summary.channelId, input.actorId ?? "")) {
			await triggerRouting.recordApprovalDenied(summary.triggerId, "user_not_allowed", input.actorName || input.actorId || "Mesh Bot", now());
			return {
				ok: false,
				status: "denied",
				summary,
				reason: "user_not_allowed"
			};
		}
		if (input.origin === "channel" && input.config) {
			const actorId = input.actorId ?? "";
			const administrators = await chatAdministratorsFor(summary.channelId, actorId);
			const check = checkUserAccess(input.config, actorId, administrators, summary.channelId);
			if (!check.isAdmin) {
				await triggerRouting.recordApprovalDenied(summary.triggerId, check.reason ?? "user_not_allowed", check.account || input.actorName || actorId || "unknown", now());
				return {
					ok: false,
					status: "denied",
					summary,
					reason: check.reason ?? "user_not_allowed"
				};
			}
		}
		if (summary.status !== "pending") return {
			ok: true,
			status: "already_decided",
			summary
		};
		const ask = await db.inbox.findById(summary.askId);
		if (!ask) return {
			ok: false,
			status: "not_found",
			reason: "ask_not_found"
		};
		const decidedAt = now();
		const resolvedAccount = input.origin === "channel" && input.config && input.actorId ? resolveBoundAccount(input.config, input.actorId) : void 0;
		const decidedBy = input.origin === "web" ? "web" : resolvedAccount || input.actorName?.trim() || input.actorId?.trim() || "channel_user";
		if (!isOpenAsk(ask)) {
			const syncedStatus = (ask.answer ? parseApprovalTextReply(ask.answer) : null)?.decision === "approve" ? "approved" : "rejected";
			if (syncedStatus === "approved") await writeApprovalGrant(summary, summary.decidedBy ?? decidedBy, summary.decidedOrigin ?? input.origin, ask.answeredAt ?? decidedAt, summary.decidedOrigin === "web" || input.origin === "web" ? "web" : input.actorId);
			const synced = {
				...summary,
				status: syncedStatus,
				decidedBy: summary.decidedBy ?? decidedBy,
				decidedOrigin: summary.decidedOrigin ?? input.origin,
				decidedAt: summary.decidedAt ?? ask.answeredAt ?? decidedAt
			};
			await db.sourceState.set(summary.channelId, `${APPROVAL_KEY_PREFIX}${summary.askId}`, JSON.stringify(synced), decidedAt);
			return {
				ok: true,
				status: "already_decided",
				summary: synced
			};
		}
		const answer = input.decision === "approve" ? input.answerText?.trim() || (summary.title ? `已批准建单（${summary.title}），请立即调用 create_ticket 创建工单。` : "已批准建单，请立即调用 create_ticket 创建工单。") : input.answerText?.trim() || "已拒绝建单（忽略本次群聊触发），请勿创建工单并结束本条邮件。";
		if (input.decision === "approve") await writeApprovalGrant(summary, decidedBy, input.origin, decidedAt, input.origin === "web" ? "web" : input.actorId);
		await db.inbox.answerByUser(summary.askId, answer, decidedAt);
		const updated = {
			...summary,
			status: input.decision === "approve" ? "approved" : "rejected",
			decidedBy,
			decidedOrigin: input.origin,
			decidedAt
		};
		await db.sourceState.set(summary.channelId, `${APPROVAL_KEY_PREFIX}${summary.askId}`, JSON.stringify(updated), decidedAt);
		if (input.wakeAnswers) await input.wakeAnswers();
		else {
			await inbox.deliverAnswers().catch(() => void 0);
			await inbox.deliver().catch(() => void 0);
		}
		return {
			ok: true,
			status: input.decision === "approve" ? "approved" : "rejected",
			summary: updated
		};
	});
	const barrier = task.then(() => void 0, () => void 0);
	deciding.set(key, barrier);
	try {
		return await task;
	} finally {
		if (deciding.get(key) === barrier) deciding.delete(key);
	}
}
async function resolveEffectiveTicketPolicy(channelId, threadId, loadConfig) {
	const config = await loadConfig(channelId);
	const { scope, chatId } = extractChatScopeAndId(channelId, threadId);
	if (scope === "direct") return "auto_create";
	return resolveGroupPolicy(config, chatId).passiveTicketPolicy;
}
// src/channel/chat/buffer.ts
const BUFFER_KEY_PREFIX = "passive_buffer:";
const DEFAULT_MAX_BUFFER_SIZE = 200;
function parseAtMs(iso) {
	const parsed = Date.parse(iso);
	return Number.isFinite(parsed) ? parsed : Date.now();
}
function appendBufferedMessage(state, message, options) {
	const maxSize = options?.maxBufferSize ?? DEFAULT_MAX_BUFFER_SIZE;
	const msgMs = parseAtMs(message.createdAt);
	if (!state || state.messages.length === 0) return {
		chatId: state?.chatId ?? "",
		...options?.chatTitle || state?.chatTitle ? { chatTitle: options?.chatTitle ?? state?.chatTitle } : {},
		firstAtMs: msgMs,
		lastAtMs: msgMs,
		anchorMessageId: message.messageId,
		...message.rootId ? { anchorRootId: message.rootId } : {},
		messages: [message]
	};
	if (state.messages.some((existing) => existing.messageId === message.messageId)) return {
		...state,
		...options?.chatTitle ? { chatTitle: options.chatTitle } : {}
	};
	const nextMessages = [...state.messages, message];
	const trimmed = nextMessages.length > maxSize ? nextMessages.slice(nextMessages.length - maxSize) : nextMessages;
	return {
		chatId: state.chatId,
		...options?.chatTitle || state.chatTitle ? { chatTitle: options?.chatTitle ?? state.chatTitle } : {},
		firstAtMs: state.firstAtMs,
		lastAtMs: Math.max(state.lastAtMs, msgMs),
		anchorMessageId: message.messageId,
		anchorRootId: message.rootId ?? state.anchorRootId,
		messages: trimmed
	};
}
function evaluateBufferReadiness(state, policy, nowMs = Date.now()) {
	if (!state || state.messages.length === 0) return {
		ready: false,
		forced: false,
		reason: "empty"
	};
	const count = state.messages.length;
	const quietSeconds = policy.observer?.quietSeconds ?? policy.quietSeconds ?? 0;
	const forceMessageCount = policy.observer?.forceMessageCount ?? policy.forceMessageCount ?? 0;
	const forceWaitSeconds = policy.observer?.forceWaitSeconds ?? policy.forceWaitSeconds ?? 0;
	if (forceMessageCount > 0 && count >= forceMessageCount) return {
		ready: true,
		forced: true,
		reason: "force_count"
	};
	const countEligible = policy.passiveMessageCount > 0 && count >= policy.passiveMessageCount;
	const intervalEligible = policy.passiveIntervalSeconds > 0 && nowMs - state.firstAtMs >= policy.passiveIntervalSeconds * 1e3;
	if (!countEligible && !intervalEligible) return {
		ready: false,
		forced: false,
		reason: "below_threshold"
	};
	if (forceWaitSeconds > 0) {
		const forceWaitMs = countEligible ? forceWaitSeconds * 1e3 : Math.max(policy.passiveIntervalSeconds, forceWaitSeconds) * 1e3;
		if (nowMs - state.firstAtMs >= forceWaitMs) return {
			ready: true,
			forced: true,
			reason: "force_wait"
		};
	}
	if (quietSeconds > 0 && nowMs - state.lastAtMs < quietSeconds * 1e3) return {
		ready: false,
		forced: false,
		reason: "quiet_debounce"
	};
	return {
		ready: true,
		forced: false,
		reason: countEligible ? "count" : "interval"
	};
}
function removeSnapshotMessages(state, consumedMessageIds) {
	const consumed = consumedMessageIds instanceof Set ? consumedMessageIds : new Set(consumedMessageIds);
	const remaining = state.messages.filter((item) => !consumed.has(item.messageId));
	if (remaining.length === 0) return {
		chatId: state.chatId,
		...state.chatTitle ? { chatTitle: state.chatTitle } : {},
		firstAtMs: 0,
		lastAtMs: 0,
		anchorMessageId: "",
		messages: []
	};
	let firstAtMs = Number.POSITIVE_INFINITY;
	let lastAtMs = Number.NEGATIVE_INFINITY;
	let anchorRootId;
	for (const item of remaining) {
		const ms = parseAtMs(item.createdAt);
		if (ms < firstAtMs) firstAtMs = ms;
		if (ms > lastAtMs) lastAtMs = ms;
		if (item.rootId) anchorRootId = item.rootId;
	}
	const lastMsg = remaining.at(-1);
	return {
		chatId: state.chatId,
		...state.chatTitle ? { chatTitle: state.chatTitle } : {},
		firstAtMs,
		lastAtMs,
		anchorMessageId: lastMsg.messageId,
		...anchorRootId ? { anchorRootId } : {},
		messages: remaining
	};
}
function formatPassiveBatchText(state) {
	const fallbackGroup = middleEllipsis(state.chatId, {
		head: 8,
		tail: 6
	});
	return [`[群聊被动聚合：${state.chatTitle ? sanitizeChatTitle(state.chatTitle, fallbackGroup) : fallbackGroup}，共 ${state.messages.length} 条消息]`, ...state.messages.map((item) => {
		const actor = formatActorDisplay(item.senderName, item.senderId);
		const cleanText = sanitizeChatText(item.text).trim();
		const parts = [];
		if (cleanText) parts.push(`[${item.createdAt}] ${actor}: ${cleanText}`);
		else parts.push(`[${item.createdAt}] ${actor}:`);
		if (item.imagePaths?.length) for (const path of item.imagePaths) parts.push(`[图片附件: ${path}]`);
		if (item.attachments?.length) {
			const lines = formatAttachmentLines(item.attachments);
			if (lines) parts.push(lines);
		}
		return parts.join("\n");
	})].join("\n");
}
function parseStoredBuffer(raw, fallbackChatId) {
	try {
		const parsed = JSON.parse(raw);
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return void 0;
		const obj = parsed;
		if (!Array.isArray(obj.messages) || typeof obj.firstAtMs !== "number" || typeof obj.anchorMessageId !== "string") return void 0;
		return {
			chatId: typeof obj.chatId === "string" && obj.chatId ? obj.chatId : fallbackChatId,
			...typeof obj.chatTitle === "string" && obj.chatTitle ? { chatTitle: obj.chatTitle } : {},
			firstAtMs: obj.firstAtMs,
			lastAtMs: typeof obj.lastAtMs === "number" ? obj.lastAtMs : obj.firstAtMs,
			anchorMessageId: obj.anchorMessageId,
			...typeof obj.anchorRootId === "string" && obj.anchorRootId ? { anchorRootId: obj.anchorRootId } : {},
			messages: obj.messages
		};
	} catch {
		return;
	}
}
async function readPassiveBuffer(channelId, chatId) {
	const row = await db.sourceState.find(channelId, `${BUFFER_KEY_PREFIX}${chatId}`);
	if (!row) return void 0;
	return parseStoredBuffer(row.value, chatId);
}
async function writePassiveBuffer(channelId, chatId, state) {
	const normalized = {
		...state,
		chatId
	};
	await db.sourceState.set(channelId, `${BUFFER_KEY_PREFIX}${chatId}`, JSON.stringify(normalized), now());
}
async function clearPassiveBuffer(channelId, chatId) {
	await db.sourceState.remove(channelId, `${BUFFER_KEY_PREFIX}${chatId}`);
}
async function listBufferedChats(channelId) {
	const rows = await db.sourceState.listByChannel(channelId);
	const result = [];
	for (const row of rows) {
		if (!row.name.startsWith(BUFFER_KEY_PREFIX)) continue;
		const chatId = row.name.slice(15);
		const parsed = parseStoredBuffer(row.value, chatId);
		if (parsed && parsed.messages.length > 0) result.push(parsed);
	}
	return result;
}
// src/channel/chat/observer.ts
const HOUR_WINDOW_MS = 36e5;
const OBSERVER_MAX_TOKENS = 512;
const MAX_TITLE_LENGTH = 120;
const MAX_SUMMARY_LENGTH = 500;
const MAX_QUOTE_LENGTH = 200;
const MAX_KEY_QUOTES = 3;
var HourlyBudgetTracker = class {
	timestamps = [];
	hydrated = false;
	hydrating = null;
	persisting = Promise.resolve();
	channelId;
	stateKey;
	constructor(options) {
		this.channelId = options?.channelId;
		this.stateKey = options?.stateKey ?? "observer_budget";
	}
	prune(nowMs) {
		const cutoff = nowMs - HOUR_WINDOW_MS;
		let dropCount = 0;
		while (dropCount < this.timestamps.length && this.timestamps[dropCount] <= cutoff) dropCount += 1;
		if (dropCount > 0) this.timestamps.splice(0, dropCount);
	}
	async hydrate(nowMs = Date.now()) {
		if (this.hydrated || !this.channelId) {
			this.hydrated = true;
			return;
		}
		if (this.hydrating) return this.hydrating;
		const channelId = this.channelId;
		this.hydrating = (async () => {
			const row = await db.sourceState.find(channelId, this.stateKey);
			if (row) try {
				const parsed = JSON.parse(row.value);
				if (Array.isArray(parsed)) {
					for (const entry of parsed) if (typeof entry === "number" && Number.isFinite(entry)) this.timestamps.push(entry);
					this.timestamps.sort((a, b) => a - b);
				}
			} catch {}
			this.prune(nowMs);
			this.hydrated = true;
		})().finally(() => {
			this.hydrating = null;
		});
		return this.hydrating;
	}
	available(limit, nowMs = Date.now()) {
		if (limit <= 0) return true;
		this.prune(nowMs);
		return this.timestamps.length < limit;
	}
	remaining(limit, nowMs = Date.now()) {
		if (limit <= 0) return Number.POSITIVE_INFINITY;
		this.prune(nowMs);
		return Math.max(0, limit - this.timestamps.length);
	}
	snapshot(limit, nowMs = Date.now()) {
		this.prune(nowMs);
		const used = this.timestamps.length;
		const normalizedLimit = Math.max(0, Math.trunc(limit));
		const remaining = normalizedLimit <= 0 ? null : Math.max(0, normalizedLimit - used);
		const oldest = this.timestamps[0];
		return {
			used,
			limit: normalizedLimit,
			remaining,
			windowResetAt: oldest !== void 0 ? new Date(oldest + HOUR_WINDOW_MS).toISOString() : null
		};
	}
	spend(nowMs = Date.now()) {
		this.prune(nowMs);
		this.timestamps.push(nowMs);
		this.timestamps.sort((a, b) => a - b);
		if (this.channelId) {
			const channelId = this.channelId;
			const snapshot = [...this.timestamps];
			const task = this.persisting.then(() => db.sourceState.set(channelId, this.stateKey, JSON.stringify(snapshot), now()));
			this.persisting = task.then(() => void 0, () => void 0);
		}
	}
	flushPersistence() {
		return this.persisting;
	}
};
function formatObserverMessageLine(item) {
	const actor = item.senderName && item.senderName !== item.senderId ? `${item.senderName} (${item.senderId})` : item.senderId;
	const body = [item.text.replace(/\s+/g, " ").trim(), [item.imagePaths?.length ? `[图片x${item.imagePaths.length}]` : "", formatAttachmentLines(item.attachments).replace(/\n/g, " ")].filter(Boolean).join(" ")].filter(Boolean).join(" ");
	return `[${item.createdAt}] ${actor}: ${body}`.trim();
}
function buildObserverPrompt(input) {
	const systemSections = [
		"你是 Supermesh 群聊静默旁听过滤器（Stateless Group Observer）。",
		"默认保持静默（verdict=\"ignore\"）。仅当群聊出现需要研发/运维介入的真实故障、报错、阻塞问题、明确需求或命中关注主题时，才返回 verdict=\"notify\"。",
		"日常寒暄、午餐奶茶、表情附和、已解决的随口闲聊一律返回 verdict=\"ignore\"。",
		"urgency 规则：仅线上故障、服务不可用、数据损坏风险或紧急发版阻塞设为 \"urgent\"，其余一律设为 \"normal\"。"
	];
	if (input.criteria.instructions.trim()) systemSections.push(`[自定义旁听规则]\n${input.criteria.instructions.trim()}`);
	if (input.criteria.focusTopics.length > 0) systemSections.push(`[重点关注主题] ${input.criteria.focusTopics.join("、")}`);
	if (input.criteria.ignoreTopics.length > 0) systemSections.push(`[明确忽略主题] ${input.criteria.ignoreTopics.join("、")}`);
	systemSections.push("请严格只输出一个合法 JSON 对象，禁止输出 Markdown 解释或多余文本，字段格式如下：", "{\"verdict\":\"ignore\"|\"notify\",\"urgency\":\"normal\"|\"urgent\",\"title\":\"简短议题标题\",\"summary\":\"一两句话概括核心问题\",\"keyQuotes\":[\"关键原话1\",\"关键原话2\"],\"reason\":\"简短判定原因\"}");
	const groupLabel = input.chatTitle ? `${input.chatTitle} (${input.chatId})` : input.chatId;
	const userSections = [`渠道: ${input.channelId} | 群聊: ${groupLabel}${input.defaultProjectId ? ` | 默认项目: ${input.defaultProjectId}` : ""}`];
	const tail = input.tailContext?.slice(-2) ?? [];
	if (tail.length > 0) userSections.push("[上文衔接（已处理，仅供语境参考）]", ...tail.map(formatObserverMessageLine));
	userSections.push(`[待评估新消息（共 ${input.messages.length} 条）]`, ...input.messages.map(formatObserverMessageLine));
	return {
		system: systemSections.join("\n"),
		user: userSections.join("\n")
	};
}
function extractJsonCandidate(rawText) {
	const trimmed = rawText.trim();
	if (!trimmed) return null;
	const fenceOpen = trimmed.indexOf("```");
	if (fenceOpen >= 0) {
		const afterOpen = fenceOpen + 3;
		const fenceClose = trimmed.indexOf("```", afterOpen);
		if (fenceClose > afterOpen) {
			let inner = trimmed.slice(afterOpen, fenceClose).trimStart();
			if (/^json(?:\s|$)/i.test(inner)) inner = inner.slice(4).trim();
			else inner = inner.trim();
			if (inner) return inner;
		}
	}
	const firstBrace = trimmed.indexOf("{");
	const lastBrace = trimmed.lastIndexOf("}");
	if (firstBrace >= 0 && lastBrace > firstBrace) return trimmed.slice(firstBrace, lastBrace + 1);
	return trimmed;
}
function parseObserverVerdict(rawText) {
	const candidate = extractJsonCandidate(rawText);
	if (!candidate) return {
		verdict: "ignore",
		reason: "unparseable_observer_output"
	};
	let parsed;
	try {
		parsed = JSON.parse(candidate);
	} catch {
		return {
			verdict: "ignore",
			reason: "unparseable_observer_output"
		};
	}
	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {
		verdict: "ignore",
		reason: "unparseable_observer_output"
	};
	const obj = parsed;
	if (obj.verdict !== "ignore" && obj.verdict !== "notify") return {
		verdict: "ignore",
		reason: "unparseable_observer_output"
	};
	const verdict = obj.verdict;
	const urgency = obj.urgency === "urgent" ? "urgent" : obj.urgency === "normal" || verdict === "notify" ? "normal" : void 0;
	const title = typeof obj.title === "string" && obj.title.trim() ? obj.title.trim().slice(0, MAX_TITLE_LENGTH) : void 0;
	const summary = typeof obj.summary === "string" && obj.summary.trim() ? obj.summary.trim().slice(0, MAX_SUMMARY_LENGTH) : void 0;
	const keyQuotes = Array.isArray(obj.keyQuotes) ? obj.keyQuotes.filter((q) => typeof q === "string" && q.trim().length > 0).slice(0, MAX_KEY_QUOTES).map((q) => q.trim().slice(0, MAX_QUOTE_LENGTH)) : void 0;
	const reason = (typeof obj.reason === "string" ? obj.reason.trim() : "") || (verdict === "notify" ? summary ?? title ?? "observer_notify" : "chitchat_ignored");
	return {
		verdict,
		...urgency ? { urgency } : {},
		...title ? { title } : {},
		...summary ? { summary } : {},
		...keyQuotes && keyQuotes.length > 0 ? { keyQuotes } : {},
		reason
	};
}
function formatObserverProposalCard(state, decision) {
	const urgencyLabel = decision.urgency === "urgent" ? "紧急" : "常规";
	const fallbackGroup = middleEllipsis(state.chatId, {
		head: 8,
		tail: 6
	});
	const header = `[旁听提案 · ${urgencyLabel} · ${state.chatTitle ? sanitizeChatTitle(state.chatTitle, fallbackGroup) : fallbackGroup}]${decision.title ? `：${decision.title}` : ""}`;
	const summaryText = decision.summary || decision.reason;
	const quotes = decision.keyQuotes && decision.keyQuotes.length > 0 ? decision.keyQuotes.slice(0, MAX_KEY_QUOTES).map((q) => sanitizeChatText(q)).filter(Boolean) : state.messages.map((item) => {
		const text = sanitizeChatText(item.text).replace(/\s+/g, " ").trim();
		const attachmentText = formatAttachmentLines(item.attachments).replace(/\n/g, " ").trim();
		const snippet = (text || attachmentText).slice(0, 80);
		const actor = formatActorDisplay(item.senderName, item.senderId);
		return snippet ? `${actor}: ${snippet}` : "";
	}).filter(Boolean).slice(-2);
	const lines = [header, `摘要：${summaryText}`];
	if (quotes.length > 0) lines.push(`关键原话：${quotes.map((q) => `「${q}」`).join("；")}`);
	const firstMsg = state.messages[0];
	const lastMsg = state.messages.at(-1);
	if (firstMsg && lastMsg) {
		const lastActor = formatActorDisplay(lastMsg.senderName, lastMsg.senderId);
		lines.push(`范围：共 ${state.messages.length} 条消息（${firstMsg.createdAt} ~ ${lastMsg.createdAt}，最新发言：${lastActor}）`);
	}
	return lines.join("\n");
}
async function resolveObserverRoute(ctx, resolveModel) {
	if (resolveModel) {
		const selected = await resolveModel();
		if (selected?.provider && selected.model) return {
			provider: selected.provider,
			model: selected.model,
			...selected.reasoningEffort ? { explicitObserverEffort: selected.reasoningEffort } : {}
		};
	} else {
		const { models } = await setting.load();
		if (models.observer?.provider && models.observer.model) return {
			provider: models.observer.provider,
			model: models.observer.model,
			...models.observer.reasoningEffort ? { explicitObserverEffort: models.observer.reasoningEffort } : {}
		};
		if (models.orchestrator?.provider && models.orchestrator.model) return {
			provider: models.orchestrator.provider,
			model: models.orchestrator.model
		};
	}
	const defaultSel = ctx.get("agentDefaultModel")?.currentSelection();
	if (defaultSel?.provider && defaultSel.model) return {
		provider: defaultSel.provider,
		model: defaultSel.model
	};
	throw new Error("observer_model_unconfigured");
}
function createDshLlmObserverEvaluator(resolveModel) {
	return async (input, signal) => {
		const ctx = getServerContext(server);
		const llm = ctx.get("llm");
		if (!llm) throw new Error("llm_unavailable");
		const route = await resolveObserverRoute(ctx, resolveModel);
		const configure = (controls, modelInfo) => {
			const efforts = modelInfo.reasoning?.efforts;
			const explicitEffort = route.explicitObserverEffort ? ReasoningEffortId(route.explicitObserverEffort) : void 0;
			const selectedEffort = explicitEffort && efforts?.some((item) => item.id === explicitEffort) ? explicitEffort : efforts?.[0]?.id;
			return {
				...controls,
				...selectedEffort === void 0 ? {} : { reasoningEffort: selectedEffort },
				maxTokens: OBSERVER_MAX_TOKENS
			};
		};
		const prepared = await llm.prepareCall({
			provider: route.provider,
			model: route.model
		}, signal, configure);
		const { system, user } = buildObserverPrompt(input);
		let rawText = "";
		for await (const chunk of prepared.stream({
			...prepared.config,
			system,
			messages: [{
				role: "user",
				content: [{
					type: "text",
					text: user
				}]
			}],
			...signal ? { signal } : {}
		})) if (chunk.type === "text-delta") rawText += chunk.text;
		else if (chunk.type === "finish" && (chunk.reason.kind === "error" || chunk.reason.kind === "aborted")) throw LlmError.fromFailure(chunk.reason.failure);
		return {
			...parseObserverVerdict(rawText),
			model: `${route.provider}/${route.model}`
		};
	};
}
// src/channel/_shared/question.ts
const questionParameters = {
	question: {
		type: "string",
		required: true,
		description: "用一句话提问，选项放在 options，不在问题中编号。"
	},
	options: {
		type: "array",
		description: "涉及范围、验收或取舍时给出 2–4 个选项，推荐项的标签加 (Recommended)。开放问题省略。",
		items: {
			type: "object",
			additionalProperties: false,
			properties: {
				label: {
					type: "string",
					required: true,
					description: "简短、互不重复的选项名称。"
				},
				description: {
					type: "string",
					description: "一句话说明取舍。"
				}
			}
		}
	},
	detail: {
		type: "string",
		description: "问题的补充背景。"
	},
	multiSelect: {
		type: "boolean",
		description: "允许多选，默认单选。"
	},
	allowCustom: {
		type: "boolean",
		description: "允许在选项之外自行填写答案。"
	}
};
function formatQuestion({ question, detail, options, multiSelect, allowCustom }) {
	const lines = [question, detail];
	if (options?.length) {
		lines.push(`${multiSelect ? "可多选" : "单选"}${allowCustom ? "，也可自填" : ""}：`);
		for (const [index, { label, description }] of options.entries()) lines.push(`${index + 1}. ${label}${description ? `：${description}` : ""}`);
	}
	return lines.filter(Boolean).join("\n");
}
// src/channel/chat/question.ts
const prefix = "ask_question:";
async function enqueueQuestion(target, { question, detail, options, multiSelect, allowCustom }) {
	const prompt = {
		question,
		detail,
		options,
		multiSelect,
		allowCustom
	};
	const message = formatQuestion(prompt);
	const group = target.threadId?.startsWith("ds-bot:group:");
	const dedupeKey = `ask:${digest([
		target.triggerId,
		group ? target.projectId : null,
		message
	])}`;
	try {
		return await db.transaction().execute(async (trx) => {
			const inbox = new Inbox(trx);
			const existing = (await inbox.listPendingAsk()).find((row) => row.origin === "orchestrator" && row.message === message && row.triggerId === target.triggerId && (!group || row.projectId === target.projectId));
			if (existing) return existing;
			const row = await inbox.enqueueAsk({
				...target,
				type: "user",
				origin: "orchestrator",
				message,
				dedupeKey
			});
			if (options?.length && target.threadId?.startsWith("ds-bot:") && !group) await new SourceState(trx).set("ds-bot", `${prefix}${row.id}`, JSON.stringify(prompt), row.createdAt);
			return row;
		});
	} catch (error) {
		const existing = (await db.inbox.listPendingAsk()).find((row) => row.dedupeKey === dedupeKey);
		if (existing) return existing;
		throw error;
	}
}
function isQuestion(value) {
	return validateArgs(questionParameters, value).length === 0;
}
async function loadQuestion(askId) {
	const row = await db.sourceState.find("ds-bot", `${prefix}${askId}`);
	if (!row) return;
	try {
		const value = JSON.parse(row.value);
		if (isQuestion(value)) return value;
	} catch {
		return;
	}
}
// src/channel/chat/adapter.ts
const FIFO_LIMIT = 256;
const OWN_MESSAGES_STATE_KEY = "own_messages";
const SEEN_INBOUND_STATE_KEY = "seen_inbound";
const ASK_MSG_PREFIX = "ask_msg:";
const OBSERVER_LAST_SPEAK_PREFIX = "observer_last_speak:";
const OBSERVER_LAST_SKIP_PREFIX = "observer_last_skip:";
const OBSERVER_LAST_ERROR_PREFIX = "observer_last_error:";
const MAX_CHAINED_OBSERVER_STEPS = 5;
const BUDGET_SKIP_RUN_DEDUP_MS = 3e5;
const REJECTION_REPLY_COOLDOWN_MS = 1e4;
function normalizeIsoTimestamp(value) {
	if (!value) return now();
	const numeric = Number(value);
	if (Number.isFinite(numeric) && numeric > 0) {
		const ms = numeric < 1e10 ? numeric * 1e3 : numeric;
		return new Date(ms).toISOString();
	}
	const parsed = Date.parse(value);
	return Number.isFinite(parsed) ? new Date(parsed).toISOString() : now();
}
function sameCredentials(left, right) {
	if (!left || !right) return left === right;
	return left.appId === right.appId && left.appSecret === right.appSecret && (left.domain ?? "") === (right.domain ?? "");
}
var BoundedFifoSet = class {
	channelId;
	stateKey;
	capacity;
	list = [];
	set = /* @__PURE__ */ new Set();
	hydrated = false;
	hydrating = null;
	constructor(channelId, stateKey, capacity = FIFO_LIMIT) {
		this.channelId = channelId;
		this.stateKey = stateKey;
		this.capacity = capacity;
	}
	async hydrate() {
		if (this.hydrated) return;
		if (this.hydrating) return this.hydrating;
		this.hydrating = (async () => {
			const row = await db.sourceState.find(this.channelId, this.stateKey);
			if (row) try {
				const parsed = JSON.parse(row.value);
				if (Array.isArray(parsed)) {
					for (const entry of parsed) if (typeof entry === "string" && entry && !this.set.has(entry)) {
						this.list.push(entry);
						this.set.add(entry);
					}
					while (this.list.length > this.capacity) {
						const oldest = this.list.shift();
						this.set.delete(oldest);
					}
				}
			} catch {}
			this.hydrated = true;
		})().finally(() => {
			this.hydrating = null;
		});
		return this.hydrating;
	}
	has(id) {
		return this.set.has(id);
	}
	async add(id) {
		await this.hydrate();
		if (!id) return false;
		if (this.set.has(id)) return false;
		this.list.push(id);
		this.set.add(id);
		while (this.list.length > this.capacity) {
			const oldest = this.list.shift();
			this.set.delete(oldest);
		}
		await db.sourceState.set(this.channelId, this.stateKey, JSON.stringify(this.list), now());
		return true;
	}
};
function createChatChannel(driver, deps) {
	const isPrivateOnly = hasDriverCapability(driver.capabilities, "private_only");
	const ownMessageIds = new BoundedFifoSet(driver.id, OWN_MESSAGES_STATE_KEY, FIFO_LIMIT);
	const seenInboundIds = new BoundedFifoSet(driver.id, SEEN_INBOUND_STATE_KEY, FIFO_LIMIT);
	const budgetTracker = new HourlyBudgetTracker({
		channelId: driver.id,
		stateKey: "observer_budget"
	});
	const chatFlushLocks = /* @__PURE__ */ new Map();
	const inFlightObserver = /* @__PURE__ */ new Map();
	const inFlightObserverMeta = /* @__PURE__ */ new Map();
	const lastBudgetRunLogMs = /* @__PURE__ */ new Map();
	const directTriggerEpoch = /* @__PURE__ */ new Map();
	const publishLocks = /* @__PURE__ */ new Map();
	const lastRejectionReplyMs = /* @__PURE__ */ new Map();
	let activeHandle = null;
	let activeCredentials = null;
	let lifecycleLock = Promise.resolve();
	let connectController = null;
	let statusState = { status: "disconnected" };
	function updateStatus(next) {
		statusState = {
			...statusState,
			...next
		};
		deps.onStatusChange?.(statusState);
	}
	async function isEnabled() {
		if (deps.isEnabled) return deps.isEnabled();
		return Boolean((await db.channel.findById(driver.id))?.enabled);
	}
	async function wakeMailboxes() {
		if (deps.wakeInbox) {
			await deps.wakeInbox();
			return;
		}
		await inbox.deliver().catch(() => void 0);
	}
	async function wakeAnswerMailboxes() {
		await inbox.deliverAnswers().catch(() => void 0);
		await wakeMailboxes();
	}
	function serializeChatFlush(chatId, fn) {
		const next = (chatFlushLocks.get(chatId) ?? Promise.resolve()).then(fn);
		const barrier = next.then(() => void 0, () => void 0);
		chatFlushLocks.set(chatId, barrier);
		return next.finally(() => {
			if (chatFlushLocks.get(chatId) === barrier) chatFlushLocks.delete(chatId);
		});
	}
	function defaultThreadRef(message) {
		const cleanChatTitle = message.chatTitle ? sanitizeChatTitle(message.chatTitle) : "";
		if (driver.resolveThreadRef) {
			const resolved = driver.resolveThreadRef(message);
			const resolvedTitle = resolved.title ? sanitizeChatTitle(resolved.title) : "";
			return {
				refId: resolved.refId,
				title: resolvedTitle || cleanChatTitle || defaultTitle(message.scope, message.senderName || message.chatId, message.text),
				url: resolved.url ?? message.url
			};
		}
		if (message.refId) return {
			refId: message.refId,
			title: cleanChatTitle || defaultTitle(message.scope, message.senderName || message.chatId, message.text),
			url: message.url
		};
		if (driver.id === "feishu") {
			if (message.scope === "direct") return {
				refId: `dm:${message.chatId}`,
				title: cleanChatTitle || defaultTitle("direct", message.senderName || message.chatId, message.text),
				url: message.url
			};
			const anchor = message.rootId || message.messageId;
			return {
				refId: `${message.chatId}:${anchor}`,
				title: cleanChatTitle || defaultTitle("group", message.chatId, message.text),
				url: message.url
			};
		}
		if (message.scope === "direct") return {
			refId: `c2c:${message.chatId}`,
			title: cleanChatTitle || defaultTitle("direct", message.senderName || message.chatId, message.text),
			url: message.url
		};
		return {
			refId: `group:${message.chatId}`,
			title: cleanChatTitle || defaultTitle("group", message.chatId, message.text),
			url: message.url
		};
	}
	function defaultTitle(scope, label, body) {
		const snippet = sanitizeChatText(body).replace(/\s+/g, " ").trim().slice(0, 40);
		const prefix = `${driver.name}${scope === "direct" ? "私聊" : "群聊"}`;
		const cleanLabel = formatActorDisplay(label);
		return snippet ? `${prefix}：${snippet}` : cleanLabel ? `${prefix} (${cleanLabel})` : prefix;
	}
	async function recordRejectedChatTrigger(message, resolvedRef, threadId, actorLabel, reason, mentioned, createdAt) {
		const existingThread = await db.thread.findByRef(driver.id, resolvedRef.refId);
		const url = resolvedRef.url ?? `thread/${threadId}`;
		const thread = existingThread ?? await recordThread({
			channel: driver.id,
			refId: resolvedRef.refId,
			kind: "chat",
			title: resolvedRef.title,
			url,
			createdAt,
			updatedAt: createdAt,
			projectId: null
		});
		const triggerId = await chatTriggerId(thread.id, "msg", message.messageId);
		await db.trigger.ingest({
			id: triggerId,
			channelId: driver.id,
			threadId: thread.id,
			kind: existingThread ? "comment" : "open",
			actorName: actorLabel,
			human: message.isBot ? 0 : 1,
			mentioned: Number(mentioned),
			text: message.text,
			url: thread.url ?? url,
			at: createdAt,
			ref: message.messageId
		});
		const meta = {
			messageId: message.messageId,
			rootId: message.rootId ?? (driver.id === "feishu" && message.scope === "group" ? message.messageId : void 0),
			parentId: message.parentId,
			replyToMessageId: message.replyToMessageId,
			chatId: message.chatId,
			scope: message.scope,
			senderId: message.senderId
		};
		await courier.record(driver.id, "trigger_meta", triggerId, meta);
		await triggerRouting.recordRejected(triggerId, reason, now());
	}
	async function sendRejectionReply(message, refId, threadId, reason, signal) {
		const key = `${message.chatId}:${message.senderId.toLowerCase()}`;
		const nowMs = Date.now();
		const prevMs = lastRejectionReplyMs.get(key);
		if (prevMs !== void 0 && nowMs - prevMs < REJECTION_REPLY_COOLDOWN_MS) return;
		lastRejectionReplyMs.set(key, nowMs);
		if (lastRejectionReplyMs.size > FIFO_LIMIT) {
			const oldest = lastRejectionReplyMs.keys().next().value;
			if (oldest !== void 0) lastRejectionReplyMs.delete(oldest);
		}
		const text = reason === "user_denied" ? "当前账号无权触发此机器人（已被加入黑名单）。" : driver.id === "ds-bot" ? "当前账号不在允许名单中，无法触发此机器人。请联系管理员检查渠道权限。" : `当前账号不在允许名单中，无法触发此机器人（标识：${message.senderId}）。请联系管理员在渠道设置中添加白名单或绑定账号。`;
		const request = {
			inboxId: `drop:${message.messageId}`,
			kind: "notice",
			scope: message.scope,
			chatId: message.chatId,
			threadId,
			refId,
			triggerId: "",
			text,
			rawMessage: text,
			replyToMessageId: message.messageId,
			...message.rootId ? { rootId: message.rootId } : {}
		};
		try {
			let sent;
			if (activeHandle?.send) sent = await activeHandle.send(request, signal);
			else {
				const credentials = await deps.loadCredentials();
				if (credentials) sent = await driver.send(request, credentials, signal);
			}
			if (sent?.remoteId) await ownMessageIds.add(sent.remoteId);
		} catch {}
	}
	async function lookupAskMessageRef(remoteIds) {
		for (const remoteId of remoteIds) {
			if (!remoteId) continue;
			const row = await db.sourceState.find(driver.id, `${ASK_MSG_PREFIX}${remoteId}`);
			if (!row) continue;
			try {
				const parsed = JSON.parse(row.value);
				if (parsed && typeof parsed === "object" && !Array.isArray(parsed) && typeof parsed.askId === "string") return parsed;
			} catch {}
		}
	}
	async function tryResolveAnswerOrApproval(message, threadId, quotedRef, effectiveMentioned, config, canDispatch) {
		const text = (message.replyText ?? message.text).trim();
		if (!text || message.mentionedOthers) return null;
		if (message.nativeAnswer && (driver.id !== "ds-bot" || message.scope !== "direct" || !canDispatch || !message.replyToMessageId?.startsWith(`question:${message.chatId}:`) || quotedRef?.kind !== "ask")) return null;
		const parsed = message.nativeAnswer ? void 0 : parseApprovalTextReply(text);
		if (!effectiveMentioned && !parsed?.isExplicitAnswerCommand) return null;
		if (quotedRef && (quotedRef.threadId !== threadId || parsed?.askId && parsed.askId !== quotedRef.askId)) return {
			action: "ignored",
			reason: "wrong_thread",
			threadId
		};
		let askId = quotedRef?.askId ?? parsed?.askId;
		let answer = parsed?.isExplicitAnswerCommand ? parsed.answerText : text;
		if (!askId) {
			if (message.replyToMessageId || message.parentId || /(?:^|\s)\/[a-z][\w-]*(?:\s|$)/i.test(text) || text.startsWith(">")) return null;
			const pending = (await db.inbox.listPendingAsk()).filter((ask) => ask.threadId === threadId);
			const reply = resolveQuestionReply(answer, pending);
			if (!reply) return null;
			if (driver.id === "ds-bot" && message.scope === "direct" && message.chatId.startsWith("dm:") && reply.answer === answer && reply.ask.deliveryState === "sending") return null;
			askId = reply.ask.id;
			answer = reply.answer;
		}
		const ask = await db.inbox.findById(askId);
		if (!ask || ask.type !== "user" || !isOpenAsk(ask)) return null;
		if ((ask.threadId ?? (ask.triggerId && (await db.trigger.findById(ask.triggerId))?.threadId)) !== threadId) return {
			action: "ignored",
			reason: "wrong_thread",
			threadId
		};
		const approval = await lookupTicketApproval(askId, driver.id);
		if (approval) {
			if (message.nativeAnswer) return null;
			const decision = !/[\r\n]/.test(answer) && parseApprovalTextReply(answer)?.decision;
			if (!decision || approval.threadId !== threadId) return null;
			const decided = await decideTicketApproval({
				askId,
				decision,
				origin: "channel",
				channelId: driver.id,
				actorId: message.senderId,
				actorName: message.senderName,
				config,
				wakeAnswers: wakeAnswerMailboxes
			});
			if (!decided.ok) return {
				action: "dropped",
				reason: decided.reason ?? "user_not_allowed",
				askId,
				threadId
			};
			return {
				action: decision === "approve" ? "approved" : "rejected",
				askId,
				threadId,
				triggerId: approval.triggerId
			};
		}
		if (!canDispatch || quotedRef?.kind === "approval") return null;
		if (!await db.inbox.answerByUser(askId, answer, now())) return {
			action: "ignored",
			reason: "already_answered",
			threadId
		};
		await wakeAnswerMailboxes();
		return {
			action: "answered",
			askId,
			threadId,
			...driver.id === "ds-bot" && ask.triggerId ? { triggerId: ask.triggerId } : {}
		};
	}
	async function resolveEffectiveProjectId(existingProjectId, defaultProjectId) {
		if (existingProjectId) return existingProjectId;
		const candidate = defaultProjectId?.trim();
		if (!candidate) return null;
		const project = await db.project.findById(candidate);
		return project ? project.id : null;
	}
	async function readObserverLastSpeak(chatId) {
		const row = await db.sourceState.find(driver.id, `${OBSERVER_LAST_SPEAK_PREFIX}${chatId}`);
		if (!row) return void 0;
		try {
			const parsed = JSON.parse(row.value);
			if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return void 0;
			const obj = parsed;
			if (typeof obj.atMs !== "number" || typeof obj.triggerId !== "string") return void 0;
			return {
				atMs: obj.atMs,
				at: typeof obj.at === "string" ? obj.at : new Date(obj.atMs).toISOString(),
				triggerId: obj.triggerId,
				urgency: obj.urgency === "urgent" ? "urgent" : "normal"
			};
		} catch {
			return;
		}
	}
	async function writeObserverLastSpeak(chatId, state) {
		await db.sourceState.set(driver.id, `${OBSERVER_LAST_SPEAK_PREFIX}${chatId}`, JSON.stringify(state), now());
	}
	async function recordObserverSkip(chatId, reason, extra) {
		await db.sourceState.set(driver.id, `${OBSERVER_LAST_SKIP_PREFIX}${chatId}`, JSON.stringify({
			reason,
			at: now(),
			...extra
		}), now());
	}
	async function coalesceUnreadPassiveOrchestratorInbox(threadId, chatId, newInboxId, doneAt) {
		const pending = await db.inbox.listPending("orchestrator");
		for (const prior of pending) {
			if (prior.id === newInboxId || prior.kind !== "trigger" || prior.readAt !== null) continue;
			const sameThread = prior.threadId === threadId;
			const sameGroupChat = !sameThread && Boolean(chatId && prior.threadId?.startsWith(`${driver.id}:`)) && (() => {
				const extracted = extractChatScopeAndId(driver.id, prior.threadId);
				return extracted.scope === "group" && extracted.chatId === chatId;
			})();
			if (!sameThread && !sameGroupChat) continue;
			const priorTrigger = prior.triggerId ? await db.trigger.findById(prior.triggerId) : void 0;
			if (priorTrigger && priorTrigger.channelId === driver.id && priorTrigger.mentioned === 0 && priorTrigger.ref === "passive_batch") await db.inbox.markDone(prior.id, doneAt);
		}
	}
	async function chatTriggerId(threadId, kind, messageId) {
		const legacy = `${threadId}:${kind}:${messageId}`;
		if (driver.id !== "ds-bot" || await db.trigger.exists(legacy)) return legacy;
		return `ds-bot:${createHash("sha256").update(JSON.stringify([
			threadId,
			kind,
			messageId
		])).digest("base64url").slice(0, 16)}`;
	}
	async function dispatchTriggerToInbox(thread, triggerId, body, createdAt, mentioned, isPassiveBatch, chatId, passedReason) {
		if (!isPassiveBatch && thread.triage === "ignored" && !mentioned) {
			await triggerRouting.recordRejected(triggerId, "ignored_thread", now());
			return;
		}
		await triggerRouting.recordAdmitted(triggerId, passedReason ?? (isPassiveBatch ? "群聊旁听聚合，进入评估" : mentioned ? "群聊 @ 提及，通过渠道准入" : "私聊消息，通过渠道准入"), now());
		if (!isPassiveBatch && await triggerRouting.dispatchToSubscribedTickets(triggerId, thread, thread.title, body)) {
			await wakeMailboxes();
			return;
		}
		const inboxId = `${triggerId}:inbox:main`;
		if (isPassiveBatch) await coalesceUnreadPassiveOrchestratorInbox(thread.id, chatId ?? "", inboxId, createdAt);
		const projectId = driver.id === "ds-bot" && chatId?.startsWith("room:") ? null : thread.projectId;
		await triggerRouting.deliver(triggerId, [{
			target: {
				key: "main",
				type: "orchestrator",
				projectId,
				ticketId: null
			},
			inboxId,
			origin: "channel",
			kind: "trigger",
			message: body,
			title: thread.title,
			threadId: thread.id,
			reason: isPassiveBatch ? "群聊旁听聚合，发给主编排评估" : "发给主编排评估归属"
		}], "进入评估：主编排", now());
		await wakeMailboxes();
	}
	async function emitPassiveTrigger(state, policy, decision) {
		if (state.messages.length === 0) return null;
		const lastMsg = state.messages.at(-1);
		const refId = driver.id === "feishu" ? state.anchorRootId ? `${state.chatId}:${state.anchorRootId}` : state.chatId : `group:${state.chatId}`;
		const canonicalThreadId = `${driver.id}:${refId}`;
		const existingThread = await db.thread.findByRef(driver.id, refId);
		const createdAt = normalizeIsoTimestamp(lastMsg.createdAt);
		const cleanStateTitle = state.chatTitle ? sanitizeChatTitle(state.chatTitle) : "";
		const cleanExistingTitle = existingThread?.title ? sanitizeChatTitle(existingThread.title) : "";
		const title = cleanStateTitle || cleanExistingTitle || defaultTitle("group", state.chatId, decision?.title ?? lastMsg.text);
		const url = `thread/${canonicalThreadId}`;
		const projectId = await resolveEffectiveProjectId(existingThread?.projectId, policy.defaultProjectId);
		const thread = await recordThread({
			channel: driver.id,
			refId,
			kind: "chat",
			title,
			url,
			createdAt: existingThread?.createdAt ?? normalizeIsoTimestamp(state.messages[0].createdAt),
			updatedAt: createdAt,
			projectId
		});
		const triggerId = await chatTriggerId(thread.id, "batch", lastMsg.messageId);
		const bodyText = decision ? formatObserverProposalCard(state, decision) : formatPassiveBatchText(state);
		await db.trigger.ingest({
			id: triggerId,
			channelId: driver.id,
			threadId: thread.id,
			kind: existingThread ? "comment" : "open",
			actorName: lastMsg.senderName || lastMsg.senderId,
			human: 1,
			mentioned: 0,
			text: bodyText,
			url: thread.url ?? url,
			at: createdAt,
			ref: "passive_batch"
		});
		const meta = {
			messageId: lastMsg.messageId,
			...state.anchorRootId ? { rootId: state.anchorRootId } : {},
			chatId: state.chatId,
			scope: "group",
			senderId: lastMsg.senderId,
			batchMessageIds: state.messages.map((item) => item.messageId),
			batchMessages: state.messages,
			...decision ? { observerDecision: decision } : {}
		};
		await courier.record(driver.id, "trigger_meta", triggerId, meta);
		await dispatchTriggerToInbox(thread, triggerId, bodyText, createdAt, false, true, state.chatId);
		return {
			triggerId,
			threadId: thread.id
		};
	}
	async function flushRawBufferState(state, policy, consumedIds) {
		if (state.messages.length === 0) return null;
		await recordChatArchiveBatch(driver.id, state.chatId, state.messages.map((item) => ({
			messageId: item.messageId,
			senderId: item.senderId,
			senderName: item.senderName,
			text: item.text,
			createdAt: item.createdAt,
			...item.rootId ? { rootId: item.rootId } : {},
			...item.replyToMessageId ? { replyToMessageId: item.replyToMessageId } : {},
			...item.imagePaths?.length ? { imagePaths: item.imagePaths } : {},
			...item.attachments?.length ? { attachments: item.attachments } : {}
		})));
		const latest = await readPassiveBuffer(driver.id, state.chatId);
		if (latest) {
			const remaining = removeSnapshotMessages(latest, consumedIds);
			if (remaining.messages.length === 0) await clearPassiveBuffer(driver.id, state.chatId);
			else await writePassiveBuffer(driver.id, state.chatId, remaining);
		}
		await advanceObserverWatermark(driver.id, state.chatId, state.messages);
		return emitPassiveTrigger(state, policy);
	}
	function trimBufferAfterWatermark(state, watermark) {
		if (!watermark) return state;
		const wmIndex = state.messages.findIndex((item) => item.messageId === watermark.lastMessageId);
		if (wmIndex >= 0) return removeSnapshotMessages(state, new Set(state.messages.slice(0, wmIndex + 1).map((item) => item.messageId)));
		const tailIds = new Set(watermark.tail.map((item) => item.messageId));
		const staleIds = state.messages.filter((item) => tailIds.has(item.messageId) || normalizeIsoTimestamp(item.createdAt) < watermark.lastAt).map((item) => item.messageId);
		if (staleIds.length === 0) return state;
		return removeSnapshotMessages(state, staleIds);
	}
	function runSingleFlightObserver(chatId, initialNowMs, signal, options) {
		const existing = inFlightObserver.get(chatId);
		if (existing) return existing;
		const manual = Boolean(options?.manual);
		const maxSteps = manual ? 1 : MAX_CHAINED_OBSERVER_STEPS;
		const task = (async () => {
			const triggered = [];
			let lastSuppressionReason;
			let lastRun;
			for (let step = 0; step < maxSteps; step++) {
				if (signal?.aborted) break;
				const prepared = await serializeChatFlush(chatId, async () => {
					const config = await deps.loadConfig();
					if (!manual && !isGroupListened(config, chatId)) return null;
					const policy = resolveGroupPolicy(config, chatId);
					if (!deps.evaluateObserver) return null;
					if (!manual && (!policy.passiveGroupEnabled || !policy.observer.enabled)) return null;
					const rawBuffer = await readPassiveBuffer(driver.id, chatId);
					if (!rawBuffer || rawBuffer.messages.length === 0) return null;
					const watermark = await readObserverWatermark(driver.id, chatId);
					const filteredBuffer = trimBufferAfterWatermark(rawBuffer, watermark);
					if (filteredBuffer.messages.length !== rawBuffer.messages.length) {
						if (filteredBuffer.messages.length === 0) {
							await clearPassiveBuffer(driver.id, chatId);
							return null;
						}
						await writePassiveBuffer(driver.id, chatId, filteredBuffer);
					}
					const effectiveNowMs = Math.max(initialNowMs, filteredBuffer.lastAtMs);
					let triggerReason = "manual";
					if (!manual) {
						const readiness = evaluateBufferReadiness(filteredBuffer, policy, effectiveNowMs);
						if (!readiness.ready) return null;
						triggerReason = [
							"count",
							"interval",
							"force_count",
							"force_wait"
						].includes(readiness.reason) ? readiness.reason : "count";
					}
					await budgetTracker.hydrate(effectiveNowMs);
					if (!budgetTracker.available(policy.observer.hourlyBudget, effectiveNowMs)) {
						await recordObserverSkip(chatId, "hourly_budget_exceeded", {
							hourlyBudget: policy.observer.hourlyBudget,
							bufferedCount: filteredBuffer.messages.length
						});
						const lastLogged = lastBudgetRunLogMs.get(chatId) ?? 0;
						const firstMsg = filteredBuffer.messages[0];
						const lastMsg = filteredBuffer.messages.at(-1);
						const skipAt = new Date(effectiveNowMs).toISOString();
						let budgetRun;
						if (manual || effectiveNowMs - lastLogged >= BUDGET_SKIP_RUN_DEDUP_MS) {
							lastBudgetRunLogMs.set(chatId, effectiveNowMs);
							budgetRun = {
								id: randomUUID(),
								channelId: driver.id,
								chatId,
								...filteredBuffer.chatTitle ? { chatTitle: filteredBuffer.chatTitle } : {},
								startedAt: skipAt,
								finishedAt: skipAt,
								durationMs: 0,
								triggerReason,
								messageCount: filteredBuffer.messages.length,
								...firstMsg ? {
									fromMessageId: firstMsg.messageId,
									fromAt: normalizeIsoTimestamp(firstMsg.createdAt)
								} : {},
								...lastMsg ? {
									toMessageId: lastMsg.messageId,
									toAt: normalizeIsoTimestamp(lastMsg.createdAt)
								} : {},
								outcome: "suppressed",
								suppressionReason: "hourly_budget_exceeded",
								reason: `已达跨群每小时旁听预算上限（${policy.observer.hourlyBudget} 次/小时）`
							};
							await recordObserverRun(driver.id, chatId, budgetRun);
						}
						return {
							budgetExceeded: true,
							budgetRun
						};
					}
					budgetTracker.spend(effectiveNowMs);
					const snapshot = {
						...filteredBuffer,
						messages: [...filteredBuffer.messages]
					};
					await recordChatArchiveBatch(driver.id, chatId, snapshot.messages.map((item) => ({
						messageId: item.messageId,
						senderId: item.senderId,
						senderName: item.senderName,
						scope: "group",
						text: item.text,
						createdAt: item.createdAt,
						...item.rootId ? { rootId: item.rootId } : {},
						...item.replyToMessageId ? { replyToMessageId: item.replyToMessageId } : {},
						...item.imagePaths?.length ? { imagePaths: item.imagePaths } : {},
						...item.attachments?.length ? { attachments: item.attachments } : {}
					})));
					return {
						budgetExceeded: false,
						snapshot,
						policy,
						watermark,
						effectiveNowMs,
						triggerReason,
						epochAtStart: directTriggerEpoch.get(chatId) ?? 0
					};
				});
				if (!prepared) break;
				if (prepared.budgetExceeded) {
					lastSuppressionReason = "hourly_budget_exceeded";
					if (prepared.budgetRun) lastRun = prepared.budgetRun;
					break;
				}
				const { snapshot, policy, watermark, effectiveNowMs, triggerReason, epochAtStart } = prepared;
				const consumedIds = new Set(snapshot.messages.map((item) => item.messageId));
				const firstMsg = snapshot.messages[0];
				const lastMsg = snapshot.messages.at(-1);
				const startedWallMs = Date.now();
				const startedAt = new Date(startedWallMs).toISOString();
				inFlightObserverMeta.set(chatId, {
					startedAt,
					messageCount: snapshot.messages.length,
					triggerReason
				});
				let decision;
				try {
					decision = await deps.evaluateObserver({
						channelId: driver.id,
						chatId,
						...snapshot.chatTitle ? { chatTitle: snapshot.chatTitle } : {},
						criteria: policy.observer.criteria,
						...watermark?.tail?.length ? { tailContext: watermark.tail.slice(-2) } : {},
						messages: snapshot.messages,
						...policy.defaultProjectId ? { defaultProjectId: policy.defaultProjectId } : {}
					}, signal);
				} catch (error) {
					inFlightObserverMeta.delete(chatId);
					const finishedWallMs = Date.now();
					const errorMessage = error instanceof Error ? error.message : String(error);
					await db.sourceState.set(driver.id, `${OBSERVER_LAST_ERROR_PREFIX}${chatId}`, JSON.stringify({
						error: errorMessage,
						at: now()
					}), now());
					const errorRun = {
						id: randomUUID(),
						channelId: driver.id,
						chatId,
						...snapshot.chatTitle ? { chatTitle: snapshot.chatTitle } : {},
						startedAt,
						finishedAt: new Date(finishedWallMs).toISOString(),
						durationMs: Math.max(0, finishedWallMs - startedWallMs),
						triggerReason,
						messageCount: snapshot.messages.length,
						...firstMsg ? {
							fromMessageId: firstMsg.messageId,
							fromAt: normalizeIsoTimestamp(firstMsg.createdAt)
						} : {},
						...lastMsg ? {
							toMessageId: lastMsg.messageId,
							toAt: normalizeIsoTimestamp(lastMsg.createdAt)
						} : {},
						outcome: "error",
						reason: errorMessage,
						error: errorMessage
					};
					await recordObserverRun(driver.id, chatId, errorRun);
					lastRun = errorRun;
					lastSuppressionReason = "observer_error";
					break;
				} finally {
					inFlightObserverMeta.delete(chatId);
				}
				const finishedWallMs = Date.now();
				const finishedAt = new Date(finishedWallMs).toISOString();
				const durationMs = Math.max(0, finishedWallMs - startedWallMs);
				const baseRun = {
					id: randomUUID(),
					channelId: driver.id,
					chatId,
					...snapshot.chatTitle ? { chatTitle: snapshot.chatTitle } : {},
					startedAt,
					finishedAt,
					durationMs,
					triggerReason,
					messageCount: snapshot.messages.length,
					...firstMsg ? {
						fromMessageId: firstMsg.messageId,
						fromAt: normalizeIsoTimestamp(firstMsg.createdAt)
					} : {},
					...lastMsg ? {
						toMessageId: lastMsg.messageId,
						toAt: normalizeIsoTimestamp(lastMsg.createdAt)
					} : {},
					...decision.model ? { model: decision.model } : {},
					verdict: decision.verdict,
					...decision.urgency ? { urgency: decision.urgency } : {},
					...decision.title ? { title: decision.title } : {},
					...decision.summary ? { summary: decision.summary } : {},
					...decision.keyQuotes?.length ? { keyQuotes: decision.keyQuotes } : {},
					reason: decision.reason
				};
				const settled = await serializeChatFlush(chatId, async () => {
					const latestBuffer = await readPassiveBuffer(driver.id, chatId);
					let remainingReady = false;
					if (latestBuffer) {
						const remaining = removeSnapshotMessages(latestBuffer, consumedIds);
						if (remaining.messages.length === 0) await clearPassiveBuffer(driver.id, chatId);
						else {
							await writePassiveBuffer(driver.id, chatId, remaining);
							const nextNowMs = Math.max(effectiveNowMs, remaining.lastAtMs);
							remainingReady = evaluateBufferReadiness(remaining, policy, nextNowMs).ready;
						}
					}
					await advanceObserverWatermark(driver.id, chatId, snapshot.messages);
					if ((directTriggerEpoch.get(chatId) ?? 0) !== epochAtStart) {
						await recordObserverSkip(chatId, "superseded_by_direct_mention");
						const run = {
							...baseRun,
							outcome: "suppressed",
							suppressionReason: "superseded_by_direct_mention"
						};
						await recordObserverRun(driver.id, chatId, run);
						return {
							outcome: null,
							reason: "superseded_by_direct_mention",
							run,
							remainingReady
						};
					}
					if (decision.verdict === "ignore") {
						await recordDismissedChitchat(driver.id, chatId, snapshot.messages, decision.reason || "chitchat_ignored");
						const run = {
							...baseRun,
							outcome: "ignore"
						};
						await recordObserverRun(driver.id, chatId, run);
						return {
							outcome: null,
							reason: "observer_ignored",
							run,
							remainingReady
						};
					}
					const isUrgent = decision.urgency === "urgent";
					const lastSpeak = await readObserverLastSpeak(chatId);
					if (!manual && !isUrgent && policy.observer.cooldownSeconds > 0 && lastSpeak && effectiveNowMs - lastSpeak.atMs < policy.observer.cooldownSeconds * 1e3) {
						await recordObserverSkip(chatId, "speak_cooldown", {
							lastTriggerId: lastSpeak.triggerId,
							title: decision.title
						});
						const run = {
							...baseRun,
							outcome: "suppressed",
							suppressionReason: "speak_cooldown"
						};
						await recordObserverRun(driver.id, chatId, run);
						return {
							outcome: null,
							reason: "speak_cooldown",
							run,
							remainingReady
						};
					}
					const sameChatPending = (await listPendingApprovals(driver.id)).filter((item) => item.chatId === chatId);
					if (sameChatPending.length > 0) {
						const duplicateUrgent = isUrgent && Boolean(decision.title?.trim()) && sameChatPending.some((item) => item.title?.trim() === decision.title?.trim());
						if (!isUrgent || duplicateUrgent) {
							const reason = duplicateUrgent ? "duplicate_pending_approval" : "pending_approval_exists";
							await recordObserverSkip(chatId, reason, {
								askId: sameChatPending[0].askId,
								title: decision.title
							});
							const run = {
								...baseRun,
								outcome: "suppressed",
								suppressionReason: reason
							};
							await recordObserverRun(driver.id, chatId, run);
							return {
								outcome: null,
								reason,
								run,
								remainingReady
							};
						}
					}
					const freshPolicy = resolveGroupPolicy(await deps.loadConfig(), chatId);
					const outcome = await emitPassiveTrigger(snapshot, freshPolicy, decision);
					if (outcome) await writeObserverLastSpeak(chatId, {
						atMs: effectiveNowMs,
						at: new Date(effectiveNowMs).toISOString(),
						triggerId: outcome.triggerId,
						urgency: isUrgent ? "urgent" : "normal"
					});
					const run = {
						...baseRun,
						outcome: "notify",
						...outcome ? {
							triggerId: outcome.triggerId,
							threadId: outcome.threadId
						} : {}
					};
					await recordObserverRun(driver.id, chatId, run);
					return {
						outcome,
						reason: void 0,
						run,
						remainingReady
					};
				});
				if (settled.outcome) triggered.push(settled.outcome);
				if (settled.reason) lastSuppressionReason = settled.reason;
				lastRun = settled.run;
				if (!settled.remainingReady) break;
			}
			return {
				triggered,
				lastSuppressionReason,
				...lastRun ? { lastRun } : {}
			};
		})().finally(() => {
			inFlightObserverMeta.delete(chatId);
			if (inFlightObserver.get(chatId) === task) inFlightObserver.delete(chatId);
		});
		inFlightObserver.set(chatId, task);
		return task;
	}
	async function landAttachments(message, signal) {
		if (!message.attachments?.length) return {
			imagePaths: [],
			files: []
		};
		const credentials = await deps.loadCredentials();
		const landed = await landChatAttachments({
			channelId: driver.id,
			attachments: message.attachments,
			uploadDir: deps.uploadDir,
			downloadAttachment: driver.downloadAttachment && credentials ? (attachment, sig) => driver.downloadAttachment(attachment, credentials, sig) : void 0,
			signal
		});
		return {
			imagePaths: landed.images.map((item) => item.localPath),
			files: landed.files
		};
	}
	function formatInboundAttachmentLines(landed) {
		return [formatLandedImageLines(landed.imagePaths), formatAttachmentLines(landed.files)].filter(Boolean).join("\n");
	}
	function parseResource(value) {
		const trimmed = value.trim();
		if (trimmed.startsWith("thread/")) {
			const threadId = trimmed.slice(7).trim();
			if (!threadId || !threadId.startsWith(`${driver.id}:`)) throw new ChannelError("invalid_resource");
			return {
				kind: "thread",
				threadId
			};
		}
		if (trimmed.startsWith("trigger/")) {
			const triggerId = trimmed.slice(8).trim();
			if (!triggerId || !triggerId.startsWith(`${driver.id}:`)) throw new ChannelError("invalid_resource");
			return {
				kind: "trigger",
				triggerId
			};
		}
		throw new ChannelError("invalid_resource");
	}
	function historyItemToChannelItem(item, fallbackUrl) {
		const ts = normalizeIsoTimestamp(item.createdAt);
		const replyTo = item.replyToMessageId ?? item.parentId;
		return {
			id: item.messageId,
			kind: "message",
			actor: item.senderName || item.senderId,
			body: formatChatMessageBody(item),
			url: item.url ?? fallbackUrl,
			createdAt: ts,
			updatedAt: ts,
			...replyTo ? { replyTo } : {}
		};
	}
	async function mapFetchedHistoryItems(fetched, chatId, fallbackUrl) {
		if (fetched.length === 0) return [];
		const archived = await readChatArchive(driver.id, chatId);
		const byId = new Map(archived.map((item) => [item.messageId, item]));
		return fetched.map((item) => {
			const prior = byId.get(item.messageId);
			return historyItemToChannelItem(prior ? {
				...prior,
				...item
			} : item, fallbackUrl);
		});
	}
	function triggerToChannelItem(trigger, fallbackUrl) {
		return {
			id: trigger.ref && trigger.ref !== "passive_batch" ? trigger.ref : trigger.id,
			kind: "message",
			actor: trigger.actorName ?? driver.id,
			body: trigger.text,
			url: trigger.url ?? fallbackUrl,
			createdAt: trigger.at,
			updatedAt: trigger.at
		};
	}
	async function collectAndRenderChatHistory(params) {
		if (params.options?.pattern !== void 0) compileSafeSearchRegex(params.options.pattern);
		if (driver.id === "ds-bot" && params.scope === "group") {
			if (!driver.fetchHistory || !await isEnabled() || !isGroupListened(await deps.loadConfig(), params.chatId)) throw new ChannelError("scope_denied");
			const credentials = await deps.loadCredentials();
			if (!credentials) throw new ChannelError("not_logged_in");
			const ranges = params.mode === "thread" || params.mode === "around" ? await readDismissedRanges(driver.id, params.chatId) : [];
			return renderChatHistoryItems(await driver.fetchHistory({
				mode: params.mode,
				scope: params.scope,
				chatId: params.chatId,
				threadId: params.thread.id,
				refId: params.thread.refId,
				messageId: params.messageId,
				limit: params.limit
			}, credentials, params.signal), ranges.map((range) => ({
				...range,
				reason: ""
			})), {
				...params.options,
				fallbackUrl: params.fallbackUrl
			});
		}
		const [archived, localTriggers, dismissedRanges] = await Promise.all([
			readChatArchive(driver.id, params.chatId),
			db.trigger.listByThread(params.thread.id, 100),
			params.scope === "group" ? readDismissedRanges(driver.id, params.chatId) : Promise.resolve([])
		]);
		const byMessageId = /* @__PURE__ */ new Map();
		for (const item of archived) byMessageId.set(item.messageId, item);
		const legacyBatchFallbackItems = [];
		for (const trig of [...localTriggers].reverse()) {
			if (trig.ref === "passive_batch") {
				const trigMeta = await courier.state(driver.id, "trigger_meta", trig.id);
				if (trigMeta?.batchMessages?.length) {
					for (const msg of trigMeta.batchMessages) if (!byMessageId.has(msg.messageId)) byMessageId.set(msg.messageId, {
						messageId: msg.messageId,
						senderId: msg.senderId,
						senderName: msg.senderName,
						text: msg.text,
						createdAt: normalizeIsoTimestamp(msg.createdAt),
						...msg.rootId ? { rootId: msg.rootId } : {},
						...msg.replyToMessageId ? { replyToMessageId: msg.replyToMessageId } : {},
						...msg.imagePaths?.length ? { imagePaths: msg.imagePaths } : {},
						...msg.attachments?.length ? { attachments: msg.attachments } : {},
						url: trig.url ?? params.fallbackUrl
					});
				} else if (!(trigMeta?.batchMessageIds?.some((id) => byMessageId.has(id)) ?? false)) legacyBatchFallbackItems.push(triggerToChannelItem(trig, params.fallbackUrl));
				continue;
			}
			const msgId = trig.ref || trig.id;
			if (!byMessageId.has(msgId)) byMessageId.set(msgId, {
				messageId: msgId,
				senderId: trig.actorName ?? driver.id,
				senderName: trig.actorName ?? driver.id,
				text: trig.text,
				createdAt: normalizeIsoTimestamp(trig.at),
				url: trig.url ?? params.fallbackUrl
			});
		}
		if (hasDriverCapability(driver.capabilities, "history") && driver.fetchHistory) {
			const credentials = await deps.loadCredentials();
			if (credentials) {
				const fetched = await driver.fetchHistory({
					mode: params.mode,
					scope: params.scope,
					chatId: params.chatId,
					threadId: params.thread.id,
					refId: params.thread.refId,
					messageId: params.messageId,
					rootId: params.rootId,
					parentId: params.parentId,
					limit: 100
				}, credentials, params.signal);
				for (const remote of fetched) {
					const prior = byMessageId.get(remote.messageId);
					byMessageId.set(remote.messageId, {
						...prior,
						...remote,
						createdAt: normalizeIsoTimestamp(remote.createdAt)
					});
				}
			}
		}
		const rendered = renderChatHistoryItems([...byMessageId.values()].sort((a, b) => normalizeIsoTimestamp(a.createdAt).localeCompare(normalizeIsoTimestamp(b.createdAt)) || a.messageId.localeCompare(b.messageId)), dismissedRanges, {
			...params.options,
			fallbackUrl: params.fallbackUrl
		});
		if (legacyBatchFallbackItems.length === 0) return rendered;
		const filteredFallback = params.options?.pattern !== void 0 ? (() => {
			const regex = compileSafeSearchRegex(params.options.pattern);
			return legacyBatchFallbackItems.filter((item) => regex.test(item.body) || regex.test(item.actor));
		})() : legacyBatchFallbackItems;
		const mergedById = /* @__PURE__ */ new Map();
		for (const item of filteredFallback) mergedById.set(item.id, item);
		for (const item of rendered) mergedById.set(item.id, item);
		return [...mergedById.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
	}
	function pageHistoryItems(items, offset, limit, latest) {
		if (!latest) return courier.page(items, offset, limit);
		const end = Math.max(0, items.length - offset);
		const start = Math.max(0, end - limit);
		const slice = items.slice(start, end);
		return {
			items: slice,
			next_offset: start > 0 ? offset + slice.length : null
		};
	}
	async function readThread(threadId, offset = 0, limit = 50, signal, options) {
		const thread = await db.thread.findById(threadId);
		if (!thread || thread.channelId !== driver.id) throw new ChannelError("not_found");
		const fallbackUrl = thread.url ?? `thread/${thread.id}`;
		const { scope, chatId } = extractChatScopeAndId(driver.id, thread.refId);
		return {
			...pageHistoryItems(await collectAndRenderChatHistory({
				mode: "thread",
				scope,
				chatId,
				thread,
				fallbackUrl,
				rootId: driver.id === "feishu" && scope === "group" && thread.refId.includes(":") ? thread.refId.slice(thread.refId.indexOf(":") + 1) : void 0,
				signal,
				options
			}), offset, limit, options?.latest),
			next_resource: null
		};
	}
	async function readTrigger(triggerId, mode = "thread", offset = 0, limit = 50, signal, options) {
		const trigger = await db.trigger.findById(triggerId);
		if (!trigger || trigger.channelId !== driver.id) throw new ChannelError("not_found");
		const thread = await db.thread.findById(trigger.threadId);
		if (!thread) throw new ChannelError("not_found");
		const fallbackUrl = thread.url ?? `thread/${thread.id}`;
		const meta = await courier.state(driver.id, "trigger_meta", trigger.id);
		const { scope, chatId } = meta ? {
			scope: meta.scope,
			chatId: meta.chatId
		} : extractChatScopeAndId(driver.id, thread.refId);
		const messageId = meta?.messageId ?? (trigger.ref && trigger.ref !== "passive_batch" ? trigger.ref : void 0);
		const rootId = meta?.rootId ?? (driver.id === "feishu" && scope === "group" && thread.refId.includes(":") ? thread.refId.slice(thread.refId.indexOf(":") + 1) : void 0);
		const parentId = meta?.parentId ?? meta?.replyToMessageId;
		if (driver.id === "ds-bot" && thread.refId.startsWith("group:")) {
			if (scope !== "group" || thread.refId !== `group:${chatId}`) throw new ChannelError("scope_denied");
			const target = mode === "parent" ? parentId : mode === "root" ? rootId ?? messageId : messageId;
			if (!target && mode !== "thread" && mode !== "around") return {
				items: [],
				next_offset: null,
				next_resource: null
			};
			return {
				...pageHistoryItems(await collectAndRenderChatHistory({
					mode,
					scope,
					chatId,
					thread,
					fallbackUrl,
					messageId: target,
					limit,
					signal,
					options
				}), offset, limit, options?.latest),
				next_resource: null
			};
		}
		if (mode === "message") {
			if (options?.pattern !== void 0) compileSafeSearchRegex(options.pattern);
			if (trigger.ref === "passive_batch" || !hasDriverCapability(driver.capabilities, "history") || !driver.fetchHistory) return {
				...courier.page([triggerToChannelItem(trigger, fallbackUrl)], offset, limit),
				next_resource: null
			};
			const credentials = await deps.loadCredentials();
			if (!credentials || !messageId) return {
				...courier.page([triggerToChannelItem(trigger, fallbackUrl)], offset, limit),
				next_resource: null
			};
			const fetched = await driver.fetchHistory({
				mode: "message",
				scope,
				chatId,
				threadId: thread.id,
				refId: thread.refId,
				messageId,
				rootId,
				parentId,
				limit: 1
			}, credentials, signal);
			const items = fetched.length > 0 ? await mapFetchedHistoryItems(fetched, chatId, fallbackUrl) : [triggerToChannelItem(trigger, fallbackUrl)];
			return {
				...courier.page(items, offset, limit),
				next_resource: null
			};
		}
		if (mode === "parent") {
			if (options?.pattern !== void 0) compileSafeSearchRegex(options.pattern);
			if (!parentId) return {
				items: [],
				next_offset: null,
				next_resource: null
			};
			if (hasDriverCapability(driver.capabilities, "history") && driver.fetchHistory) {
				const credentials = await deps.loadCredentials();
				if (credentials) {
					const fetched = await driver.fetchHistory({
						mode: "parent",
						scope,
						chatId,
						threadId: thread.id,
						refId: thread.refId,
						messageId: parentId,
						rootId,
						parentId,
						limit: 1
					}, credentials, signal);
					if (fetched.length > 0) return {
						...courier.page(await mapFetchedHistoryItems(fetched, chatId, fallbackUrl), offset, limit),
						next_resource: null
					};
				}
			}
			const localTriggers = await db.trigger.listByRef(driver.id, parentId);
			if (localTriggers.length > 0) {
				const items = localTriggers.map((item) => triggerToChannelItem(item, fallbackUrl));
				return {
					...courier.page(items, offset, limit),
					next_resource: null
				};
			}
			const foundParent = (await readChatArchive(driver.id, chatId)).find((item) => item.messageId === parentId);
			const items = foundParent ? [historyItemToChannelItem(foundParent, fallbackUrl)] : [];
			return {
				...courier.page(items, offset, limit),
				next_resource: null
			};
		}
		if (mode === "root") {
			if (options?.pattern !== void 0) compileSafeSearchRegex(options.pattern);
			const targetId = rootId ?? messageId;
			if (hasDriverCapability(driver.capabilities, "history") && driver.fetchHistory && targetId) {
				const credentials = await deps.loadCredentials();
				if (credentials) {
					const fetched = await driver.fetchHistory({
						mode: "root",
						scope,
						chatId,
						threadId: thread.id,
						refId: thread.refId,
						messageId: targetId,
						rootId,
						parentId,
						limit: 1
					}, credentials, signal);
					if (fetched.length > 0) return {
						...courier.page(await mapFetchedHistoryItems(fetched, chatId, fallbackUrl), offset, limit),
						next_resource: null
					};
				}
			}
			if (targetId) {
				const foundRoot = (await readChatArchive(driver.id, chatId)).find((item) => item.messageId === targetId);
				if (foundRoot) return {
					...courier.page([historyItemToChannelItem(foundRoot, fallbackUrl)], offset, limit),
					next_resource: null
				};
			}
			const earliest = (await db.trigger.listByThread(thread.id, 100)).at(-1) ?? trigger;
			return {
				...courier.page([triggerToChannelItem(earliest, fallbackUrl)], offset, limit),
				next_resource: null
			};
		}
		return {
			...pageHistoryItems(await collectAndRenderChatHistory({
				mode,
				scope,
				chatId,
				thread,
				fallbackUrl,
				messageId,
				rootId,
				parentId,
				signal,
				options
			}), offset, limit, options?.latest),
			next_resource: null
		};
	}
	async function tickPassiveFlush(nowMs = Date.now()) {
		if (isPrivateOnly) return [];
		if (!await isEnabled()) return [];
		const config = await deps.loadConfig();
		const buffered = await listBufferedChats(driver.id);
		const triggered = [];
		for (const state of buffered) {
			if (!isGroupListened(config, state.chatId)) continue;
			const policy = resolveGroupPolicy(config, state.chatId);
			if (!policy.passiveGroupEnabled) continue;
			if (!evaluateBufferReadiness(state, policy, nowMs).ready) continue;
			if (policy.observer.enabled && Boolean(deps.evaluateObserver)) {
				if (inFlightObserver.has(state.chatId)) continue;
				const result = await runSingleFlightObserver(state.chatId, nowMs);
				for (const item of result.triggered) triggered.push(item.triggerId);
				continue;
			}
			const outcome = await serializeChatFlush(state.chatId, async () => {
				const freshState = await readPassiveBuffer(driver.id, state.chatId);
				if (!freshState || !evaluateBufferReadiness(freshState, policy, nowMs).ready) return null;
				const snapshot = {
					...freshState,
					messages: [...freshState.messages]
				};
				const consumedIds = new Set(snapshot.messages.map((item) => item.messageId));
				return flushRawBufferState(snapshot, policy, consumedIds);
			});
			if (outcome) triggered.push(outcome.triggerId);
		}
		return triggered;
	}
	async function handleInteraction(action) {
		if (!await isEnabled()) return {
			ok: false,
			status: "denied",
			reason: "channel_disabled"
		};
		if (isMeshBotSender$1(driver.id, action.senderId)) return {
			ok: false,
			status: "denied",
			reason: "user_not_allowed"
		};
		if (action.actionId) {
			if (!await seenInboundIds.add(`act:${action.actionId}`)) return {
				ok: true,
				status: "already_decided",
				summary: await lookupTicketApproval(action.askId, driver.id)
			};
		}
		const config = isPrivateOnly ? void 0 : await deps.loadConfig();
		if (action.senderId && action.chatId) {
			const access = config ? checkUserAccess(config, action.senderId, await chatAdministratorsFor(driver.id, action.senderId)) : {
				allowed: true,
				denied: false,
				isAdmin: true
			};
			const extracted = action.threadId ? extractChatScopeAndId(driver.id, action.threadId) : void 0;
			await recordChatKnownMember(driver.id, {
				senderId: action.senderId,
				senderName: action.senderName || action.senderId,
				scope: extracted?.scope ?? (isPrivateOnly ? "direct" : "group"),
				chatId: action.chatId,
				lastSeenAt: normalizeIsoTimestamp(action.createdAt),
				...!access.allowed ? { lastDroppedReason: access.reason ?? "user_not_allowed" } : {}
			});
		}
		return decideTicketApproval({
			askId: action.askId,
			decision: action.decision,
			origin: "channel",
			channelId: driver.id,
			actorId: action.senderId,
			actorName: action.senderName,
			config,
			wakeAnswers: wakeAnswerMailboxes
		});
	}
	async function handleInbound(message, signal) {
		if (!await isEnabled()) return {
			action: "ignored",
			reason: "channel_disabled"
		};
		await Promise.all([ownMessageIds.hydrate(), seenInboundIds.hydrate()]);
		if (message.isSelf || statusState.botId && message.senderId === statusState.botId) {
			if (message.messageId) await ownMessageIds.add(message.messageId);
			return {
				action: "ignored",
				reason: "self_message"
			};
		}
		if (driver.id === "ds-bot") {
			const address = parseDsBotChatId(message.chatId);
			if (!address || address.scope !== message.scope || address.botId !== (await deps.loadCredentials())?.appId) return {
				action: "ignored",
				reason: "wrong_thread"
			};
			const sender = `ds-bot:${address.botId}`;
			const workPrefix = `${message.chatId}:work:`;
			if (message.isBot || address.workId || message.messageId.startsWith(workPrefix) || isMeshBotSender$1(driver.id, message.senderId)) {
				const prefix = `${sender}:bot:`;
				const caller = message.senderId.startsWith(prefix) ? message.senderId.slice(prefix.length) : "";
				if (!(address.scope === "direct" ? address.workId && message.messageId === message.chatId : message.isBot && message.mentionedBot && message.messageId.startsWith(workPrefix) && /^[^:\s]+$/.test(message.messageId.slice(workPrefix.length))) || caller === address.botId || !/^[^:\s]+$/.test(caller) || message.nativeAnswer || message.refId) return {
					action: "ignored",
					reason: "bot_message"
				};
				if (!message.isBot) message = {
					...message,
					isBot: true
				};
			} else if (message.senderId !== `${sender}:user`) return {
				action: "ignored",
				reason: "user_not_allowed"
			};
		}
		if (message.eventId) {
			if (!await seenInboundIds.add(`evt:${message.eventId}`)) return {
				action: "deduped",
				reason: "duplicate_event"
			};
		}
		if (message.messageId) {
			if (!await seenInboundIds.add(`msg:${message.messageId}`)) return {
				action: "deduped",
				reason: "duplicate_message"
			};
		}
		if (message.isBot && driver.id !== "ds-bot") return {
			action: "ignored",
			reason: "bot_message"
		};
		if (isPrivateOnly && message.scope !== "direct") return {
			action: "ignored",
			reason: "group_unsupported"
		};
		const config = await deps.loadConfig();
		if (!isPrivateOnly && message.scope === "group" && !isGroupListened(config, message.chatId)) return {
			action: "ignored",
			reason: "group_not_listened"
		};
		const quotedIds = [message.replyToMessageId, message.parentId].filter((id) => Boolean(id));
		const quotedBot = quotedIds.some((id) => ownMessageIds.has(id));
		const quotedAskRef = quotedIds.length > 0 ? await lookupAskMessageRef(quotedIds) : void 0;
		const quotedBotAddressed = !message.mentionedOthers;
		const effectiveMentioned = message.scope === "direct" || message.mentionedBot || quotedBotAddressed && (quotedBot || Boolean(quotedAskRef));
		if (driver.id === "ds-bot" && !effectiveMentioned && !resolveGroupPolicy(config, message.chatId).passiveGroupEnabled) return {
			action: "ignored",
			reason: "passive_disabled"
		};
		const resolvedRef = defaultThreadRef(message);
		const threadId = `${driver.id}:${resolvedRef.refId}`;
		const access = isPrivateOnly ? {
			allowed: true,
			denied: false,
			role: "admin",
			canDispatch: true
		} : evaluateChatAccess(config, {
			channelId: driver.id,
			userId: message.senderId,
			scope: message.scope,
			chatId: message.chatId,
			administrators: await chatAdministratorsFor(driver.id, message.senderId)
		});
		const actorLabel = access.account || message.senderName || message.senderId;
		const seenAt = normalizeIsoTimestamp(message.createdAt);
		await recordChatKnownMember(driver.id, {
			senderId: message.senderId,
			senderName: message.senderName || message.senderId,
			scope: message.scope,
			chatId: message.chatId,
			...message.chatTitle ? { chatTitle: message.chatTitle } : {},
			lastSeenAt: seenAt,
			...!access.allowed ? { lastDroppedReason: access.reason ?? "user_not_allowed" } : {}
		});
		if (!access.allowed) {
			const reason = access.reason ?? "user_not_allowed";
			if (access.denied || effectiveMentioned) await recordRejectedChatTrigger(message, resolvedRef, threadId, actorLabel, reason, effectiveMentioned, seenAt);
			if (effectiveMentioned) await sendRejectionReply(message, resolvedRef.refId, threadId, reason, signal);
			return {
				action: "dropped",
				reason,
				threadId
			};
		}
		const answered = !message.isBot && await tryResolveAnswerOrApproval(message, threadId, quotedAskRef, effectiveMentioned, isPrivateOnly ? void 0 : config, access.canDispatch);
		if (answered) {
			if (message.text.trim()) {
				const answeredAt = normalizeIsoTimestamp(message.createdAt);
				await recordChatArchiveMessage(driver.id, message.chatId, {
					messageId: message.messageId,
					senderId: message.senderId,
					senderName: actorLabel,
					scope: message.scope,
					mentionedBot: effectiveMentioned,
					text: message.text,
					createdAt: answeredAt,
					...message.replyToMessageId ? { replyToMessageId: message.replyToMessageId } : {},
					...message.rootId ? { rootId: message.rootId } : {},
					...message.parentId ? { parentId: message.parentId } : {},
					...message.url ? { url: message.url } : {}
				});
				await recordChatRoomMeta(driver.id, {
					chatId: message.chatId,
					scope: message.scope,
					...message.chatTitle ? { title: message.chatTitle } : {},
					lastMessageAt: answeredAt,
					lastMessagePreview: message.text,
					lastSenderName: actorLabel
				});
			}
			return answered;
		}
		if (message.nativeAnswer) return {
			action: "ignored",
			reason: "unmatched_answer",
			threadId
		};
		if (effectiveMentioned) {
			const groupPolicy = message.scope === "group" ? resolveGroupPolicy(config, message.chatId) : void 0;
			if (!(isPrivateOnly ? true : message.scope === "direct" ? config.directEnabled : groupPolicy.directEnabled)) {
				await recordRejectedChatTrigger(message, resolvedRef, threadId, actorLabel, "direct_disabled", effectiveMentioned, seenAt);
				return {
					action: "ignored",
					reason: "direct_disabled",
					threadId
				};
			}
			const landed = await landAttachments(message, signal);
			const fullText = [message.text.trim(), formatInboundAttachmentLines(landed)].filter(Boolean).join("\n");
			if (!fullText) return {
				action: "ignored",
				reason: "empty_message",
				threadId
			};
			const createdAt = normalizeIsoTimestamp(message.createdAt);
			const directTriggerId = await chatTriggerId(threadId, "msg", message.messageId);
			await recordChatArchiveMessage(driver.id, message.chatId, {
				messageId: message.messageId,
				senderId: message.senderId,
				senderName: actorLabel,
				scope: message.scope,
				mentionedBot: effectiveMentioned,
				triggerId: directTriggerId,
				...message.isBot ? { isBot: true } : {},
				...driver.id === "ds-bot" ? { threadId } : {},
				text: message.text,
				createdAt,
				...message.replyToMessageId ? { replyToMessageId: message.replyToMessageId } : {},
				...message.rootId ? { rootId: message.rootId } : {},
				...message.parentId ? { parentId: message.parentId } : {},
				...message.url ? { url: message.url } : {},
				...landed.imagePaths.length > 0 ? { imagePaths: landed.imagePaths } : {},
				...landed.files.length > 0 ? { attachments: landed.files } : {}
			});
			await recordChatRoomMeta(driver.id, {
				chatId: message.chatId,
				scope: message.scope,
				...message.chatTitle ? { title: message.chatTitle } : {},
				lastMessageAt: createdAt,
				lastMessagePreview: fullText,
				lastSenderName: actorLabel
			});
			if (message.scope === "group" && !message.isBot) {
				directTriggerEpoch.set(message.chatId, (directTriggerEpoch.get(message.chatId) ?? 0) + 1);
				await serializeChatFlush(message.chatId, async () => {
					const pendingBuf = await readPassiveBuffer(driver.id, message.chatId);
					const directBufferedItem = {
						messageId: message.messageId,
						senderId: message.senderId,
						senderName: actorLabel,
						text: message.text,
						createdAt,
						...message.rootId ? { rootId: message.rootId } : {},
						...message.replyToMessageId ? { replyToMessageId: message.replyToMessageId } : {},
						...landed.imagePaths.length > 0 ? { imagePaths: landed.imagePaths } : {},
						...landed.files.length > 0 ? { attachments: landed.files } : {}
					};
					await advanceObserverWatermark(driver.id, message.chatId, [...pendingBuf?.messages ?? [], directBufferedItem]);
					await clearPassiveBuffer(driver.id, message.chatId);
				});
			}
			const existingThread = await db.thread.findByRef(driver.id, resolvedRef.refId);
			const url = resolvedRef.url ?? `thread/${threadId}`;
			const projectId = await resolveEffectiveProjectId(existingThread?.projectId, groupPolicy?.defaultProjectId);
			const cleanExistingTitle = existingThread?.title ? sanitizeChatTitle(existingThread.title) : "";
			const thread = await recordThread({
				channel: driver.id,
				refId: resolvedRef.refId,
				kind: "chat",
				title: cleanExistingTitle || resolvedRef.title,
				url,
				createdAt: existingThread?.createdAt ?? createdAt,
				updatedAt: createdAt,
				projectId
			});
			const triggerId = thread.id === threadId ? directTriggerId : await chatTriggerId(thread.id, "msg", message.messageId);
			await db.trigger.ingest({
				id: triggerId,
				channelId: driver.id,
				threadId: thread.id,
				kind: existingThread ? "comment" : "open",
				actorName: actorLabel,
				human: message.isBot ? 0 : 1,
				mentioned: Number(effectiveMentioned),
				text: fullText,
				url: thread.url ?? url,
				at: createdAt,
				ref: message.messageId
			});
			const meta = {
				messageId: message.messageId,
				rootId: message.rootId ?? (driver.id === "feishu" && message.scope === "group" ? message.messageId : void 0),
				parentId: message.parentId,
				replyToMessageId: message.replyToMessageId,
				chatId: message.chatId,
				scope: message.scope,
				senderId: message.senderId,
				senderRole: access.role,
				...message.round ? { round: message.round } : {}
			};
			await courier.record(driver.id, "trigger_meta", triggerId, meta);
			await dispatchTriggerToInbox(thread, triggerId, message.round ? `${fullText}\n\n${formatRoundContext(message.round)}` : fullText, createdAt, effectiveMentioned, false, message.chatId, message.scope === "direct" ? "私聊消息，通过渠道准入" : "群聊 @ 提及，通过渠道准入");
			return {
				action: "triggered",
				triggerId,
				threadId: thread.id
			};
		}
		if (message.scope !== "group") {
			if (message.text.trim()) {
				const directAt = normalizeIsoTimestamp(message.createdAt);
				await recordChatArchiveMessage(driver.id, message.chatId, {
					messageId: message.messageId,
					senderId: message.senderId,
					senderName: actorLabel,
					scope: message.scope,
					text: message.text,
					createdAt: directAt,
					...message.replyToMessageId ? { replyToMessageId: message.replyToMessageId } : {},
					...message.rootId ? { rootId: message.rootId } : {},
					...message.parentId ? { parentId: message.parentId } : {},
					...message.url ? { url: message.url } : {}
				});
				await recordChatRoomMeta(driver.id, {
					chatId: message.chatId,
					scope: message.scope,
					...message.chatTitle ? { title: message.chatTitle } : {},
					lastMessageAt: directAt,
					lastMessagePreview: message.text,
					lastSenderName: actorLabel
				});
			}
			return {
				action: "ignored",
				reason: "direct_not_mentioned"
			};
		}
		const policy = resolveGroupPolicy(config, message.chatId);
		if (!policy.passiveGroupEnabled) {
			const landed = await landAttachments(message, signal);
			if (message.text.trim() || landed.imagePaths.length > 0 || landed.files.length > 0) {
				const groupAt = normalizeIsoTimestamp(message.createdAt);
				await recordChatArchiveMessage(driver.id, message.chatId, {
					messageId: message.messageId,
					senderId: message.senderId,
					senderName: actorLabel,
					scope: "group",
					text: message.text,
					createdAt: groupAt,
					...message.replyToMessageId ? { replyToMessageId: message.replyToMessageId } : {},
					...message.rootId ? { rootId: message.rootId } : {},
					...message.parentId ? { parentId: message.parentId } : {},
					...message.url ? { url: message.url } : {},
					...landed.imagePaths.length > 0 ? { imagePaths: landed.imagePaths } : {},
					...landed.files.length > 0 ? { attachments: landed.files } : {}
				});
				await recordChatRoomMeta(driver.id, {
					chatId: message.chatId,
					scope: "group",
					...message.chatTitle ? { title: message.chatTitle } : {},
					lastMessageAt: groupAt,
					lastMessagePreview: message.text.trim() ? message.text : formatAttachmentPreview(landed.files, landed.imagePaths.length) || formatInboundAttachmentLines(landed),
					lastSenderName: actorLabel
				});
			}
			return {
				action: "ignored",
				reason: "passive_disabled"
			};
		}
		const landed = await landAttachments(message, signal);
		if (!message.text.trim() && landed.imagePaths.length === 0 && landed.files.length === 0) return {
			action: "ignored",
			reason: "empty_message"
		};
		const createdAt = normalizeIsoTimestamp(message.createdAt);
		await recordChatArchiveMessage(driver.id, message.chatId, {
			messageId: message.messageId,
			senderId: message.senderId,
			senderName: actorLabel,
			scope: "group",
			text: message.text,
			createdAt,
			...message.replyToMessageId ? { replyToMessageId: message.replyToMessageId } : {},
			...message.rootId ? { rootId: message.rootId } : {},
			...message.parentId ? { parentId: message.parentId } : {},
			...message.url ? { url: message.url } : {},
			...landed.imagePaths.length > 0 ? { imagePaths: landed.imagePaths } : {},
			...landed.files.length > 0 ? { attachments: landed.files } : {}
		});
		await recordChatRoomMeta(driver.id, {
			chatId: message.chatId,
			scope: "group",
			...message.chatTitle ? { title: message.chatTitle } : {},
			lastMessageAt: createdAt,
			lastMessagePreview: message.text.trim() ? message.text : formatAttachmentPreview(landed.files, landed.imagePaths.length) || formatInboundAttachmentLines(landed),
			lastSenderName: actorLabel
		});
		const defaultGroupThreadId = `${driver.id}:${driver.id === "feishu" ? message.chatId : `group:${message.chatId}`}`;
		const bufferedStep = await serializeChatFlush(message.chatId, async () => {
			const current = await readPassiveBuffer(driver.id, message.chatId);
			const next = appendBufferedMessage(current ? {
				...current,
				chatId: message.chatId
			} : {
				chatId: message.chatId,
				firstAtMs: 0,
				lastAtMs: 0,
				anchorMessageId: message.messageId,
				messages: []
			}, {
				messageId: message.messageId,
				senderId: message.senderId,
				senderName: actorLabel,
				text: message.text,
				createdAt,
				rootId: message.rootId,
				replyToMessageId: message.replyToMessageId,
				...landed.imagePaths.length > 0 ? { imagePaths: landed.imagePaths } : {},
				...landed.files.length > 0 ? { attachments: landed.files } : {}
			}, { chatTitle: message.chatTitle });
			await writePassiveBuffer(driver.id, message.chatId, next);
			const effectiveNowMs = next.lastAtMs;
			return {
				next,
				effectiveNowMs,
				readiness: evaluateBufferReadiness(next, policy, effectiveNowMs)
			};
		});
		if (!bufferedStep.readiness.ready) return {
			action: "buffered",
			threadId: defaultGroupThreadId
		};
		if (policy.observer.enabled && Boolean(deps.evaluateObserver)) {
			if (inFlightObserver.has(message.chatId)) return {
				action: "buffered",
				threadId: defaultGroupThreadId
			};
			const result = await runSingleFlightObserver(message.chatId, bufferedStep.effectiveNowMs, signal);
			const latestTrigger = result.triggered.at(-1);
			if (latestTrigger) return {
				action: "triggered",
				triggerId: latestTrigger.triggerId,
				threadId: latestTrigger.threadId
			};
			if (result.lastSuppressionReason === "hourly_budget_exceeded" || result.lastSuppressionReason === "observer_error") return {
				action: "buffered",
				reason: result.lastSuppressionReason,
				threadId: defaultGroupThreadId
			};
			return {
				action: "ignored",
				reason: result.lastSuppressionReason ?? "observer_ignored",
				threadId: defaultGroupThreadId
			};
		}
		const flushed = await serializeChatFlush(message.chatId, async () => {
			const freshState = await readPassiveBuffer(driver.id, message.chatId);
			if (!freshState) return null;
			const effectiveNowMs = freshState.lastAtMs;
			if (!evaluateBufferReadiness(freshState, policy, effectiveNowMs).ready) return null;
			const snapshot = {
				...freshState,
				messages: [...freshState.messages]
			};
			const consumedIds = new Set(snapshot.messages.map((item) => item.messageId));
			return flushRawBufferState(snapshot, policy, consumedIds);
		});
		if (flushed) return {
			action: "triggered",
			triggerId: flushed.triggerId,
			threadId: flushed.threadId
		};
		return {
			action: "buffered",
			threadId: defaultGroupThreadId
		};
	}
	async function deliverTargetNotice(row, signal) {
		let posting = false;
		try {
			if (!await isEnabled()) return {
				ok: false,
				reason: "channel_disabled"
			};
			const credentials = await deps.loadCredentials();
			if (!credentials) return {
				ok: false,
				reason: "not_logged_in"
			};
			const receiptKey = `target-notice:${row.targetType}:${row.targetId}`;
			const receipt = await courier.state(driver.id, receiptKey, `receipt:${row.id}`);
			if (receipt) {
				if (receipt.gone) return {
					ok: false,
					reason: "gone"
				};
				await db.inbox.resetDelivery(row.id, now());
				await db.inbox.markDone(row.id, now());
				return {
					ok: true,
					remoteId: receipt.remoteId
				};
			}
			if (row.nextRetryAt && row.nextRetryAt > now()) return {
				ok: false,
				reason: "retry_pending"
			};
			if (row.deliveryState === "failed" && row.nextRetryAt === null || row.deliveryState === "sending" || row.deliveryError === "publishing") {
				await courier.stall(row, "transport_unknown");
				return {
					ok: false,
					reason: "transport_unknown"
				};
			}
			const current = await db.inbox.findById(row.id);
			if (!current || current.status !== "pending" || current.type !== row.type || current.kind !== row.kind) return {
				ok: false,
				reason: "delivery_superseded"
			};
			const targetType = current.targetType === "bot" ? "bot" : "group";
			const request = {
				inboxId: current.id,
				kind: "notice",
				scope: targetType === "bot" ? "direct" : "group",
				chatId: targetType === "bot" ? `dm:${current.targetId}` : String(current.targetId),
				threadId: "",
				refId: "",
				triggerId: "",
				text: current.message,
				rawMessage: current.message,
				target: {
					type: targetType,
					id: String(current.targetId)
				}
			};
			await db.inbox.markSending(current.id);
			posting = true;
			const sent = activeHandle?.send ? await activeHandle.send(request, signal) : await driver.send(request, credentials, signal);
			await courier.record(driver.id, receiptKey, `receipt:${current.id}`, {
				remoteId: sent.remoteId,
				url: sent.url,
				at: now()
			});
			await db.inbox.resetDelivery(current.id, now());
			await db.inbox.markDone(current.id, now());
			return {
				ok: true,
				remoteId: sent.remoteId
			};
		} catch (error) {
			if (error instanceof ChannelError && error.code === "gone" || Boolean(driver.isGoneError?.(error))) {
				await courier.stall(row, "gone");
				if (signal?.aborted) throw error;
				return {
					ok: false,
					reason: "gone"
				};
			}
			const code = courier.failureCode(error);
			const reason = courier.failure(error, true);
			if (posting && ![
				"rate_limited",
				"forbidden",
				"not_found",
				"not_logged_in",
				"remote_rejected"
			].includes(code)) await courier.stall(row, reason);
			else if (![
				"human_paused",
				"channel_disabled",
				"not_logged_in",
				"retry_pending"
			].includes(code)) {
				const current = await db.inbox.findById(row.id);
				const settings = await setting.load();
				const attempts = current.deliveryAttempts + (posting ? 0 : 1);
				if (attempts >= settings.deliveryMaxAttempts) await courier.stall(current, reason);
				else {
					const seconds = courier.retryDelay(error, attempts, settings.deliveryRetryCeilingSeconds);
					const nextRetryAt = new Date(Date.now() + seconds * 1e3).toISOString();
					if (posting) await db.inbox.recordAttemptFailure(current.id, reason, nextRetryAt);
					else await db.inbox.recordDeliveryFailure(current.id, reason, nextRetryAt);
				}
			}
			if (signal?.aborted) throw error;
			return {
				ok: false,
				reason: posting && code === "interrupted" ? "transport_unknown" : reason
			};
		}
	}
	async function publish(inboxId, signal) {
		const deliver = async () => {
			let row = await db.inbox.findById(inboxId);
			if (!row) return {
				ok: false,
				reason: "unknown_delivery"
			};
			if (row.status === "done") return { ok: true };
			if (row.status === "cancelled") return {
				ok: false,
				reason: "delivery_superseded"
			};
			if (row.type === "user" && row.kind === "notice" && row.replyPurpose === "notice" && !row.triggerId && row.channelId === driver.id && (row.targetType === "bot" || row.targetType === "group") && row.targetId) return deliverTargetNotice(row, signal);
			let posting = false;
			try {
				if (row.type !== "user" || !["notice", "ask"].includes(row.kind) || !row.triggerId) throw new ChannelError("invalid_delivery");
				const trigger = await db.trigger.findById(row.triggerId);
				const thread = trigger ? await db.thread.findById(trigger.threadId) : void 0;
				if (!trigger || !thread || thread.channelId !== driver.id || thread.kind !== "chat" || row.threadId && row.threadId !== thread.id) throw new ChannelError("no_reply_address");
				if (!await isEnabled()) return {
					ok: false,
					reason: "channel_disabled"
				};
				const credentials = await deps.loadCredentials();
				if (!credentials) return {
					ok: false,
					reason: "not_logged_in"
				};
				if (row.ticketId) {
					const ticket = await db.ticket.findById(row.ticketId);
					if (row.kind === "ask" && ticket && [
						"done",
						"completed",
						"cancelled"
					].includes(ticket.status)) throw new ChannelError("delivery_superseded");
					if (!ticket) throw new ChannelError("scope_denied");
					if (ticket.paused) throw new ChannelError("human_paused");
					if (!(await db.ticketThread.listTicketIds(thread.id)).includes(ticket.id)) throw new ChannelError("unsubscribed_thread");
				}
				const receipt = await courier.state(driver.id, thread.refId, `receipt:${row.id}`);
				if (receipt) {
					if (receipt.gone) return {
						ok: false,
						reason: "gone"
					};
					await db.inbox.resetDelivery(row.id, now());
					if (row.kind === "notice") await db.inbox.markDone(row.id, now());
					return {
						ok: true,
						remoteId: receipt.remoteId
					};
				}
				if (row.nextRetryAt && row.nextRetryAt > now()) return {
					ok: false,
					reason: "retry_pending"
				};
				for (const previous of await db.inbox.listOutgoing()) {
					if (previous.id === row.id || previous.seq >= row.seq || previous.ticketId !== row.ticketId || previous.status !== "pending" || previous.deliveryState !== "sending" && previous.deliveryError !== "publishing") continue;
					if ((previous.threadId ?? (previous.triggerId ? (await db.trigger.findById(previous.triggerId))?.threadId : void 0)) === thread.id && !await courier.state(driver.id, thread.refId, `receipt:${previous.id}`)) {
						await courier.blocked(row, "earlier_delivery_pending");
						return {
							ok: false,
							reason: "earlier_delivery_pending"
						};
					}
				}
				if (row.deliveryState === "failed" && row.nextRetryAt === null || row.deliveryState === "sending" || row.deliveryError === "publishing") {
					await courier.stall(row, "transport_unknown");
					return {
						ok: false,
						reason: "transport_unknown"
					};
				}
				const current = await db.inbox.findById(row.id);
				if (!current || current.status !== "pending" || current.type !== row.type || current.kind !== row.kind) return {
					ok: false,
					reason: "delivery_superseded"
				};
				const approval = current.kind === "ask" ? await lookupTicketApproval(current.id, driver.id) : void 0;
				if (approval && approval.status !== "pending") return { ok: true };
				const meta = await courier.state(driver.id, "trigger_meta", trigger.id);
				const { scope, chatId } = meta ? {
					scope: meta.scope,
					chatId: meta.chatId
				} : extractChatScopeAndId(driver.id, thread.refId);
				const replyToMessageId = meta?.messageId ?? (trigger.ref && trigger.ref !== "passive_batch" ? trigger.ref : void 0);
				const rootId = meta?.rootId ?? (driver.id === "feishu" && scope === "group" && thread.refId.includes(":") ? thread.refId.slice(thread.refId.indexOf(":") + 1) : void 0);
				let outboundKind = "notice";
				let text = current.message;
				const reply = driver.id === "ds-bot" && scope === "group" ? `请点击「回复」引用这条消息，或直接 @${activeHandle?.status?.().botName || statusState.botName || "Mesh"} ` : driver.id === "ds-bot" || driver.id === "qq" ? "请点击「回复」引用这条消息" : hasDriverCapability(driver.capabilities, "quote") ? "请引用这条消息" : "请直接";
				if (approval) {
					outboundKind = "approval";
					text = `${approval.title ? `【建单确认】${approval.title}` : "【建单确认】检测到可跟进事项"}\n${approval.summary || current.message}\n\n${reply}回复「同意」确认建单，或回复「忽略」取消。`;
				} else if (current.kind === "ask") {
					outboundKind = "ask";
					text = `${current.message}\n\n${reply}回答即可。`;
				}
				if (current.kind === "ask" && (await db.inbox.listPendingAsk()).some((ask) => ask.threadId === thread.id && ask.id !== current.id)) text += questionReplyHint;
				const request = {
					inboxId: current.id,
					kind: outboundKind,
					scope,
					chatId,
					threadId: thread.id,
					refId: thread.refId,
					triggerId: trigger.id,
					text,
					rawMessage: current.message,
					...replyToMessageId ? { replyToMessageId } : {},
					...rootId ? { rootId } : {},
					...approval ? { approval } : {},
					...driver.id === "ds-bot" && scope === "direct" && outboundKind === "ask" ? { question: await loadQuestion(current.id) } : {}
				};
				await db.inbox.markSending(current.id);
				posting = true;
				const sent = activeHandle?.send ? await activeHandle.send(request, signal) : await driver.send(request, credentials, signal);
				const remoteIds = [sent.remoteId, ...sent.remoteIdAliases ?? []].filter(Boolean);
				const nativeQuestion = driver.id === "ds-bot" && sent.remoteId?.startsWith("question:");
				const rememberAsk = async () => {
					if (current.kind !== "ask" || !sent.remoteId) return;
					const askRef = {
						askId: current.id,
						kind: outboundKind === "approval" ? "approval" : "ask",
						threadId: thread.id,
						triggerId: trigger.id,
						createdAt: now()
					};
					for (const id of remoteIds) await db.sourceState.set(driver.id, `${ASK_MSG_PREFIX}${id}`, JSON.stringify(askRef), now());
					if (driver.id === "ds-bot" && !nativeQuestion) {
						const key = `${ASK_MSG_PREFIX}${dsBotQuoteKey(chatId, text)}`;
						const previous = await db.sourceState.find(driver.id, key);
						await db.sourceState.set(driver.id, key, previous ? "{}" : JSON.stringify(askRef), now());
					}
					if (approval) await attachApprovalRemoteMessage(driver.id, current.id, sent.remoteId);
				};
				if (nativeQuestion) await rememberAsk();
				for (const id of remoteIds) await ownMessageIds.add(id);
				const sentAt = now();
				const botName = statusState.botName || driver.name;
				await recordChatArchiveMessage(driver.id, chatId, {
					messageId: sent.remoteId || `bot:${current.id}`,
					senderId: statusState.botId || driver.id,
					senderName: botName,
					isBot: true,
					scope,
					kind: outboundKind,
					triggerId: trigger.id,
					...driver.id === "ds-bot" ? { threadId: thread.id } : {},
					text: current.message,
					createdAt: sentAt,
					...replyToMessageId ? { replyToMessageId } : {},
					...rootId ? { rootId } : {},
					...sent.url ?? thread.url ? { url: sent.url ?? thread.url ?? void 0 } : {}
				});
				await recordChatRoomMeta(driver.id, {
					chatId,
					scope,
					...thread.title ? { title: thread.title } : {},
					lastMessageAt: sentAt,
					lastMessagePreview: current.message,
					lastSenderName: botName
				});
				if (!nativeQuestion) await rememberAsk();
				const savedReceipt = {
					remoteId: sent.remoteId,
					url: sent.url ?? thread.url,
					at: now()
				};
				await courier.record(driver.id, thread.refId, `receipt:${current.id}`, savedReceipt);
				await db.inbox.resetDelivery(current.id, sentAt);
				if (current.kind === "notice") await db.inbox.markDone(current.id, now());
				return {
					ok: true,
					remoteId: sent.remoteId
				};
			} catch (error) {
				if (error instanceof ChannelError && error.code === "gone" || Boolean(driver.isGoneError?.(error))) {
					const trigger = row.triggerId ? await db.trigger.findById(row.triggerId) : void 0;
					const thread = trigger ? await db.thread.findById(trigger.threadId) : void 0;
					if ((row.kind === "ask" ? await lookupTicketApproval(row.id, driver.id) : void 0) && thread) {
						await courier.record(driver.id, thread.refId, `receipt:${row.id}`, {
							remoteId: "",
							gone: true,
							at: now()
						});
						await db.inbox.markStalled(row.id, "gone");
					} else await courier.stall(row, "gone");
					if (signal?.aborted) throw error;
					return {
						ok: false,
						reason: "gone"
					};
				}
				const code = courier.failureCode(error);
				const reason = courier.failure(error, true);
				if (posting && ![
					"rate_limited",
					"forbidden",
					"not_found",
					"not_logged_in",
					"remote_rejected"
				].includes(code)) await courier.stall(row, reason);
				else if (![
					"human_paused",
					"channel_disabled",
					"not_logged_in",
					"retry_pending"
				].includes(code)) {
					row = await db.inbox.findById(row.id);
					const settings = await setting.load();
					const attempts = row.deliveryAttempts + (posting ? 0 : 1);
					if (attempts >= settings.deliveryMaxAttempts) await courier.stall(row, reason);
					else {
						const seconds = courier.retryDelay(error, attempts, settings.deliveryRetryCeilingSeconds);
						const nextRetryAt = new Date(Date.now() + seconds * 1e3).toISOString();
						if (posting) await db.inbox.recordAttemptFailure(row.id, reason, nextRetryAt);
						else await db.inbox.recordDeliveryFailure(row.id, reason, nextRetryAt);
					}
				}
				if (signal?.aborted) throw error;
				return {
					ok: false,
					reason: posting && code === "interrupted" ? "transport_unknown" : reason
				};
			}
		};
		return singlet.immediate(`${driver.id}:exclusive:publish:${inboxId}`, async () => {
			const row = await db.inbox.findById(inboxId);
			const trigger = row?.triggerId ? await db.trigger.findById(row.triggerId) : void 0;
			const key = `${driver.id}:${trigger ? trigger.threadId : inboxId}`;
			const task = (publishLocks.get(key) ?? Promise.resolve()).then(deliver);
			const barrier = task.then(() => void 0, () => void 0);
			publishLocks.set(key, barrier);
			try {
				return await task;
			} finally {
				if (publishLocks.get(key) === barrier) publishLocks.delete(key);
			}
		});
	}
	async function connectInternal(credentials, signal) {
		if (activeHandle && sameCredentials(activeCredentials, credentials) && statusState.status === "connected") return;
		await stopInternal();
		const controller = new AbortController();
		connectController = controller;
		const combinedSignal = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
		updateStatus({
			status: "connecting",
			lastError: null
		});
		try {
			const handle = await driver.connect(credentials, {
				onMessage: (message) => handleInbound(message, controller.signal),
				onInteraction: (action) => handleInteraction(action),
				onStatusChange: (driverStatus) => {
					updateStatus(driverStatus);
				}
			}, combinedSignal);
			if (controller.signal.aborted) {
				await handle.stop().catch(() => void 0);
				return;
			}
			activeHandle = handle;
			activeCredentials = credentials;
			const currentFromHandle = handle.status?.();
			updateStatus({
				status: currentFromHandle?.status ?? "connected",
				...currentFromHandle?.botId ? { botId: currentFromHandle.botId } : {},
				...currentFromHandle?.botName ? { botName: currentFromHandle.botName } : {},
				...currentFromHandle?.botAvatar !== void 0 ? { botAvatar: currentFromHandle.botAvatar } : {},
				lastConnectedAt: currentFromHandle?.lastConnectedAt ?? now(),
				lastError: null
			});
		} catch (error) {
			updateStatus({
				status: "error",
				lastError: error instanceof Error ? error.message : String(error)
			});
			throw error;
		}
	}
	async function stopInternal() {
		const controller = connectController;
		connectController = null;
		controller?.abort(/* @__PURE__ */ new Error("chat_channel_stopped"));
		const handle = activeHandle;
		activeHandle = null;
		activeCredentials = null;
		if (handle) await handle.stop().catch(() => void 0);
		statusState = { status: "disconnected" };
		deps.onStatusChange?.(statusState);
	}
	function runLifecycle(action) {
		const next = lifecycleLock.then(action);
		lifecycleLock = next.then(() => void 0, () => void 0);
		return next;
	}
	return {
		id: driver.id,
		driver,
		connectionStatus() {
			if (activeHandle?.status) return {
				...statusState,
				...activeHandle.status()
			};
			return { ...statusState };
		},
		async start(signal) {
			return runLifecycle(async () => {
				if (!await isEnabled()) return;
				const credentials = await deps.loadCredentials();
				if (!credentials) return;
				await connectInternal(credentials, signal);
			});
		},
		async stop() {
			return runLifecycle(() => stopInternal());
		},
		async reconcile(signal) {
			await runLifecycle(async () => {
				const enabled = await isEnabled();
				const credentials = enabled ? await deps.loadCredentials() : null;
				if (!enabled || !credentials) {
					if (activeHandle || statusState.status !== "disconnected") await stopInternal();
					return;
				}
				if (!activeHandle || !sameCredentials(activeCredentials, credentials) || statusState.status === "disconnected" || statusState.status === "error") await connectInternal(credentials, signal);
			});
			if (await isEnabled()) await tickPassiveFlush();
		},
		tickPassiveFlush,
		async getObserverRuntimeState(nowMs = Date.now()) {
			const config = await deps.loadConfig();
			await budgetTracker.hydrate(nowMs);
			const evaluating = {};
			for (const [id, meta] of inFlightObserverMeta) evaluating[id] = { ...meta };
			return {
				budget: budgetTracker.snapshot(config.observer.hourlyBudget, nowMs),
				evaluating
			};
		},
		async triggerManualObserver(chatId, signal) {
			const trimmed = chatId.trim();
			if (!trimmed) throw new TypeError("invalid_chat_id");
			if (!deps.evaluateObserver) return {
				status: "error",
				reason: "observer_unavailable"
			};
			const currentBuffer = await readPassiveBuffer(driver.id, trimmed);
			if (!currentBuffer || currentBuffer.messages.length === 0) return {
				status: "empty_buffer",
				reason: "no_buffered_messages"
			};
			const result = await runSingleFlightObserver(trimmed, Date.now(), signal, { manual: true });
			const latestTrigger = result.triggered.at(-1);
			if (latestTrigger) return {
				status: "triggered",
				triggerId: latestTrigger.triggerId,
				threadId: latestTrigger.threadId,
				...result.lastRun ? { run: result.lastRun } : {}
			};
			if (result.lastSuppressionReason === "observer_error") return {
				status: "error",
				reason: result.lastRun?.error ?? "observer_error",
				...result.lastRun ? { run: result.lastRun } : {}
			};
			if (result.lastSuppressionReason === "observer_ignored") return {
				status: "ignored",
				reason: result.lastRun?.reason ?? "observer_ignored",
				...result.lastRun ? { run: result.lastRun } : {}
			};
			return {
				status: "suppressed",
				reason: result.lastSuppressionReason ?? "suppressed",
				...result.lastRun ? { run: result.lastRun } : {}
			};
		},
		handleInteraction,
		handleInbound,
		async probe(_projectId, signal) {
			if (!await isEnabled()) throw new ChannelError("channel_disabled");
			const credentials = await deps.loadCredentials();
			if (!credentials) throw new ChannelError("not_logged_in");
			const profile = await driver.probe(credentials, signal);
			return {
				providerId: profile.botId,
				login: profile.botName,
				repositoryId: driver.id,
				defaultBranch: null
			};
		},
		async normalize(resource) {
			const parsed = parseResource(resource);
			return parsed.kind === "thread" ? `thread/${parsed.threadId}` : `trigger/${parsed.triggerId}`;
		},
		async readable(resource) {
			try {
				parseResource(resource);
				return true;
			} catch {
				return false;
			}
		},
		readThread,
		readTrigger,
		async read(resource, offset = 0, limit = 50, signal, options) {
			const parsed = parseResource(resource);
			if (parsed.kind === "thread") return readThread(parsed.threadId, offset, limit, signal, options);
			return readTrigger(parsed.triggerId, options?.mode ?? "thread", offset, limit, signal, options);
		},
		publish,
		async flush(signal) {
			signal?.throwIfAborted();
			if (!await isEnabled()) return [];
			if (!await deps.loadCredentials()) return [];
			const results = [];
			for (const row of await db.inbox.listOutgoing()) {
				signal?.throwIfAborted();
				if (row.status !== "pending" || row.deliveryState === "failed" && row.nextRetryAt === null) continue;
				const trigger = row.triggerId ? await db.trigger.findById(row.triggerId) : void 0;
				if ((trigger ? trigger.channelId : row.channelId) === driver.id) results.push({
					id: row.id,
					...await publish(row.id, signal)
				});
			}
			return results;
		}
	};
}
export { array as $, triggerStrength as A, registerDsBot as B, shortKind as C, latestTriggerStrength as D, isChannelAdministrator as E, authorizationDenialMessage as F, roleModel as G, addressedToBot as H, channel as I, defineService as J, administrator as K, chat as L, ticketTarget as M, triggerRouting as N, registerMissingThreads as O, authorization as P, DSH_PLUGIN_HOME as Q, meshRoomContext as R, references as S, readChatArchive as T, ticketAllowed as U, parseDsBotChatId as V, ticketAuthorizationRequired as W, db as X, singlet as Y, isOpenAsk as Z, devops as _, hasTicketApprovalGrant as a, number as at, session as b, resolveEffectiveTicketPolicy as c, timestamp as ct, recordThread as d, isChatChannelId as dt, cursorAt as et, worker as f, listChatChannelIds as ft, worktree as g, project as h, resolveGroupPolicy as ht, findTicketApprovalGrant as i, now as it, courier as j, resolveChatTriggerAuthority as k, bindThreads as l, ChannelError as lt, server as m, isGroupListened as mt, questionParameters as n, escapeRegex$1 as nt, normalizeAndValidateTicketApproval as o, record$2 as ot, archive as p, extractChatScopeAndId as pt, setting as q, consumeTicketApprovalGrant as r, identity as rt, registerTicketApproval as s, text as st, enqueueQuestion as t, digest as tt, closeThread as u, formatRoundContext as ut, shell as v, chatEnvironment as w, inbox as x, channelProxyEnvironment as y, readDsBotGroupHistory as z };
