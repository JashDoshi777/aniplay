// Vercel runs files in /api as functions. server.mjs serves the same check elsewhere.
import { availability } from '../server/availability.mjs'
export default availability
