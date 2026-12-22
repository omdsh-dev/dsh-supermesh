import type { ParameterPropertySpec } from '@deepseek-ai/dsh-tools'

export const visualBlockParameterSpec = {
  type: 'object',
  additionalProperties: false,
  description: '可选统一可视化块（用于 Web 成果页/行动中心及飞书/微信/QQ 卡片与长图/PDF 渲染）：支持核心结论、要点、指标对比、执行步骤计划、变更全景雷达、图片/前后对比图/Mermaid 流程图与产物链接。',
  properties: {
    headline: { type: 'string', description: '一句话核心结论（展示在卡片与可视化面板顶部）。' },
    highlights: { type: 'array', items: { type: 'string' }, description: '2-5 条用户可见的核心要点。' },
    metrics: {
      type: 'array',
      description: '关键量化指标对比（如耗时、通过率、体积变化）。',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          label: { type: 'string', required: true },
          value: { type: 'string', required: true },
          before: { type: 'string' },
          delta: { type: 'string' },
          tone: { type: 'string', enum: ['good', 'warn', 'neutral'] },
        },
      },
    },
    steps: {
      type: 'array',
      description: '方案计划或关键步骤清单（适用于方案确认、拆解说明与阶段进度）。',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          title: { type: 'string', required: true },
          detail: { type: 'string' },
          status: { type: 'string', enum: ['pending', 'active', 'done', 'risk'] },
        },
      },
    },
    changeOverview: {
      type: 'object',
      additionalProperties: false,
      description: '工程变更全景概览：变更维度雷达、核心改动模块与验证通过状态。',
      properties: {
        dimensions: {
          type: 'array',
          description: '架构/依赖/数据层/接口/配置/UI/测试/兼容性影响雷达。',
          items: {
            type: 'object',
            additionalProperties: false,
            properties: {
              key: { type: 'string', enum: ['framework', 'dependencies', 'schema', 'api', 'config', 'ui', 'tests', 'breaking'], required: true },
              label: { type: 'string', required: true },
              status: { type: 'string', enum: ['changed', 'unchanged', 'risk'], required: true },
              detail: { type: 'string', required: true },
            },
          },
        },
        modules: {
          type: 'array',
          description: '核心变动模块列表。',
          items: {
            type: 'object',
            additionalProperties: false,
            properties: {
              area: { type: 'string', required: true },
              action: { type: 'string', enum: ['added', 'modified', 'refactored', 'removed', 'fixed'], required: true },
              summary: { type: 'string', required: true },
            },
          },
        },
        verifications: {
          type: 'array',
          description: '验证项与通过徽章。',
          items: {
            type: 'object',
            additionalProperties: false,
            properties: {
              name: { type: 'string', required: true },
              status: { type: 'string', enum: ['passed', 'failed', 'skipped'], required: true },
              detail: { type: 'string' },
            },
          },
        },
      },
    },
    visuals: {
      type: 'array',
      description: '可视化视觉成果：image（单图截图/效果图）、compare（改动前/后双图对比）、mermaid（架构/流程图）。本地文件路径将自动持久化托管。',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          kind: { type: 'string', enum: ['image', 'compare', 'mermaid'], required: true },
          title: { type: 'string', required: true },
          caption: { type: 'string' },
          path: { type: 'string', description: 'kind=image 时本地图片路径（PNG/JPG/WebP/SVG）。' },
          beforePath: { type: 'string', description: 'kind=compare 时改动前图片路径。' },
          afterPath: { type: 'string', description: 'kind=compare 时改动后图片路径。' },
          beforeLabel: { type: 'string' },
          afterLabel: { type: 'string' },
          diagram: { type: 'string', description: 'kind=mermaid 时 Mermaid 图源码。' },
        },
      },
    },
    artifacts: {
      type: 'array',
      description: '可供预览或下载的交付产物（如演示视频 .mp4/.webm/.mov、Markdown 报告、PDF、HTML 预览页或线上 URL）。',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          title: { type: 'string', required: true },
          kind: { type: 'string', enum: ['pdf', 'report', 'html', 'video', 'file', 'url'] },
          pathOrUrl: { type: 'string', required: true },
        },
      },
    },
  },
} as const satisfies ParameterPropertySpec
