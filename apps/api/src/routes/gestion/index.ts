import { versementsGestion } from './versements.js';
import { naturesGestion } from './natures.js';
import { rapportGestion } from './rapport.js';
import { emailFacultatif } from '../../lib/email.js';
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
import { brancherJournal } from '../../lib/journal.js';
import { rafraichirSite } from '../../lib/site.js';
import { pagination } from '../../lib/acces.js';

/**
 * Back-office : tout ce qui est sous /gestion est reserve au personnel.
 * L'administrateur (direction) et le superviseur peuvent tout faire, sauf les comptes de
 * direction et les reglages, reserves a l'administrateur ; l'agent de recouvrement voit les abonnes et
 * les paiements. Les chauffeurs et eboueurs auront leur propre application.
 */
export async function gestionRoutes(app: FastifyInstance) {
  // Il faut au moins un droit sur le back-office (le rôle de la personne en décide).
  app.addHook('preHandler', exigerDroit());
  // Modifications du parc et des équipements faites par d'autres que la direction : notées pour elle.
  brancherJournal(app);

  // Ce que le site public affiche : après un changement réussi, il est rafraîchi tout de suite.
  const VITRINE = ['/gestion/publications', '/gestion/realisations', '/gestion/equipe-site', '/gestion/communes', '/gestion/zones', '/gestion/tarifs', '/gestion/reglages', '/gestion/devises'];
  app.addHook('onResponse', async (request, reply) => {
    if (request.method === 'GET' || reply.statusCode >= 400) return;
    const url = request.routeOptions.url ?? '';
    if (VITRINE.some((v) => url === v || url.startsWith(`${v}/`))) rafraichirSite();
  });

  /** Notifications de la direction : ce que les autres ont modifié au parc et aux équipements. */
  app.get('/activites', { preHandler: exigerDroit('roles.gerer') }, async (request, reply) => {
    const { take, skip, page, taille } = pagination(request.query);
    const moi = agentDe(request);
    const [total, elements] = await Promise.all([
      prisma.activite.count(),
      prisma.activite.findMany({ orderBy: { creeLe: 'desc' }, take, skip }),
    ]);
    const vuesLe = (await prisma.personnel.findUnique({ where: { id: moi.id }, select: { activitesVuesLe: true } }))?.activitesVuesLe ?? null;
    return reply.send({
      data: {
        total,
        page,
        taille,
        vuesLe,
        elements: elements.map((a) => ({ ...a, nouvelle: !vuesLe || a.creeLe > vuesLe })),
      },
    });
  });

  app.get('/activites/nonlues', async (request, reply) => {
    const moi = agentDe(request);
    if (!(request.droits ?? []).includes('roles.gerer')) return reply.send({ data: { nombre: 0 } });
    const vuesLe = (await prisma.personnel.findUnique({ where: { id: moi.id }, select: { activitesVuesLe: true } }))?.activitesVuesLe;
    const nombre = await prisma.activite.count({ where: vuesLe ? { creeLe: { gt: vuesLe } } : {} });
    return reply.send({ data: { nombre } });
  });

  app.post('/activites/vues', { preHandler: exigerDroit('roles.gerer') }, async (request, reply) => {
    await prisma.personnel.update({ where: { id: agentDe(request).id }, data: { activitesVuesLe: new Date() } });
    return reply.send({ data: { nombre: 0 } });
  });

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
        email: agent.email,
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

  /** Sa propre adresse e-mail professionnelle. */
  app.put('/moi/email', async (request, reply) => {
    const { email } = lire(z.object({ email: emailFacultatif }), request.body);
    await prisma.personnel.update({ where: { id: agentDe(request).id }, data: { email: email ?? null } });
    return reply.send({ data: { email: email ?? null } });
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
  await app.register(rapportGestion);
  await app.register(naturesGestion);
  await app.register(versementsGestion);
  await app.register(devisesGestion);
  await app.register(parcGestion);
  await app.register(incidentsGestion);
  await app.register(entretienGestion);
  await app.register(tarifsGestion);
  await app.register(equipementsGestion);
  await app.register(planningGestion);
  await app.register(incarnerGestion);
}
