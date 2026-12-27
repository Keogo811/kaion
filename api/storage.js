// Inventaire du stockage, pour le propriétaire : place occupée, et fichiers déjà arrivés qu'il est inutile de renvoyer.
import { json, guard } from '../server/http.js';
import { onlyOwner } from '../server/owner.js';
import { inventory } from '../server/catalogue.js';

export const POST = guard(async (req) => {
  onlyOwner(req);
  return json(await inventory());
});
