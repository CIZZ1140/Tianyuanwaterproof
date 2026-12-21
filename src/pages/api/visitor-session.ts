import type { APIRoute } from 'astro';
import { changeSession } from '../../lib/dashboard-session';

export const prerender = false;
export const POST: APIRoute = ({ request }) => changeSession(request);
