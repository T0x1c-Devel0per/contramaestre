// Un proceso aparte que intenta reservar. Lo usa puente.test.mjs para que varios compitan de verdad.
import { crearCoordinacion } from '../equipo/puente/coordinacion.mjs';

const [raiz, carpeta, quien] = process.argv.slice(2);
process.stdout.write(JSON.stringify(await crearCoordinacion({ raiz }).reservar({ carpeta, motivo: 'prueba', quien })));
