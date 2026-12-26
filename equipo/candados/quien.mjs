// Antes de llamar al puente: firma con el cargo y el código reales del agente. Lo que el agente haya puesto se cambia.
import { cambiar, firma, leerEntrada } from './comun.mjs';

const e = await leerEntrada();
cambiar({ ...(e.tool_input ?? {}), quien: firma(e) });
