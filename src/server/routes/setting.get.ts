import { defineHandler } from 'h3'
import { DSH_MANAGED_REPOS_HOME } from '@/config/paths'
import { setting } from '@/service/setting'

export default defineHandler(async () => ({
  ...(await setting.load()),
  defaultReposBaseDir: DSH_MANAGED_REPOS_HOME,
}))
