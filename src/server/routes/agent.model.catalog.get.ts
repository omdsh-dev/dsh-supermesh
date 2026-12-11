import { defineHandler } from 'h3'
import { modelCatalog } from '@/service/model-catalog'

export default defineHandler(async () => modelCatalog.list())
