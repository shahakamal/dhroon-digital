import { Router } from 'express';
import { adminCatalogRoutes } from './catalogRoutes';
import { adminGovernanceRoutes } from './governanceRoutes';
import { adminOverviewRoutes } from './overviewRoutes';

export const adminRoutes = Router();

adminRoutes.use(adminOverviewRoutes);
adminRoutes.use(adminCatalogRoutes);
adminRoutes.use(adminGovernanceRoutes);
