import type { FastifyInstance } from 'fastify';
import { agentDe, exigerDroit } from '../../lib/acces.js';
import { z } from 'zod';
import { lire } from '../../lib/erreurs.js';
import { imageSchema } from '../../lib/medias.js';
import { rolesGestion } from './roles.js';
import { prisma } from '../../prisma.js';
import { entretienGestion } from './entretien.js';
import { tarifsGestion } from './tarifs.js';
import { equipementsGestion } from './equipements.js';
import { incidentsGestion } from './incidents.js';
import { devisesGestion } from './devises.js';
import { demandesGestion } from './demandes.js';
import { menagesGestion } from './menages.js';
import { mediasGestion } from './medias.js';
import { paiementsGestion } from './paiements.js';
import { parcGestion } from './parc.js';
import { planningGestion } from './planning.js';
import { personnelGestion } from './personnel.js';
import { equipeSiteGestion } from './equipe-site.js';
import { realisationsGestion } from './realisations.js';
import { publicationsGestion } from './publications.js';
import { reglagesGestion } from './reglages.js';
import { tableauGestion } from './tableau.js';
import { tourneesGestion } from './tournees.js';
import { bandeauIncarnation, incarnerGestion } from './incarner.js';
import { zonesGestion } from './zones.js';

/**
 * Back-office : tout ce qui est sous /gestion est reserve au personnel.
 * L'administrateur (direction) et le superviseur peuvent tout faire, sauf les comptes de
 * direction et les reglages, reserves a l'administrateur ; l'agent de recouvrement voit les abonnes et
 * les paiements. Les chauffeurs et eboueurs auront leur propre application.
 */
export async function gestionRoutes(app: FastifyInstance) {
  // Il faut au moins un droit sur le back-office (le rôle de la personne en décide).
  app.addHook('preHandler', exigerDroit());

  app.get('/moi', async (request, reply) => {
    const agent = agentDe(request);
    const equipe = agent.equipeId
      ? await prisma.equipe.findUnique({ where: { id: agent.equipeId }, select: { id: true, nom: true } })
      : null;
    return reply.send({
      data: {
        id: agent.id,
        nom: agent.nom,
        telephone: agent.telephone,
        poste: agent.poste,
        photo: agent.photo,
        role: agent.roleId ? await prisma.role.findUnique({ where: { id: agent.roleId }, select: { id: true, nom: true } }) : null,
        droits: request.droits ?? [],
        equipe,
        motDePasseDefini: (await prisma.identifiant.count({ where: { telephone: agent.telephone } })) > 0,
        incarnation: await bandeauIncarnation(request.incarnation),
      },
    });
  });

  /** Sa propre photo de profil : chacun peut la changer. */
  app.put('/moi/photo', async (request, reply) => {
    const { photo } = lire(z.object({ photo: imageSchema.nullable() }), request.body);
    await prisma.personnel.update({ where: { id: agentDe(request).id }, data: { photo } });
    return reply.send({ data: { photo } });
  });

  await app.register(tableauGestion);
  await app.register(rolesGestion);
  await app.register(menagesGestion);
  await app.register(demandesGestion);
  await app.register(tourneesGestion);
  await app.register(paiementsGestion);
  await app.register(personnelGestion);
  await app.register(zonesGestion);
  await app.register(realisationsGestion);
  await app.register(publicationsGestion);
  await app.register(equipeSiteGestion);
  await app.register(mediasGestion);
  await app.register(reglagesGestion);
  await app.register(devisesGestion);
  await app.register(parcGestion);
  await app.register(incidentsGestion);
  await app.register(entretienGestion);
  await app.register(tarifsGestion);
  await app.register(equipementsGestion);
  await app.register(planningGestion);
  await app.register(incarnerGestion);
}
