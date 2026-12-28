import { defineHandler } from 'h3'
import { processing } from '@/service/processing'

export default defineHandler(async () => processing.state())
