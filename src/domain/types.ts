export const PRODUCTS = ["MERCHANT_CENTER", "GA4", "YOUTUBE"] as const;
export type Product = (typeof PRODUCTS)[number];
export type ToolProduct = Product | "MANAGER";

export type Eligibility = "RECOMMENDED" | "CONTEXT_DEPENDENT" | "NOT_RELEVANT" | "UNSUPPORTED";
export type Relationship =
  | "NOT_LINKED"
  | "INVITATION_PENDING_SENT"
  | "INVITATION_PENDING_RECEIVED"
  | "ACTIVE"
  | "AUTO_LINKED_BM"
  | "REJECTED"
  | "REMOVED";
export type Operational = "HEALTHY" | "NEEDS_ATTENTION" | "FAILED" | "AWAITING_DATA" | "UNKNOWN" | "NOT_APPLICABLE";
export type Utilization = "NOT_ACTIVATED" | "ACTIVATED" | "IN_USE" | "NOT_OBSERVABLE" | "NOT_APPLICABLE";
export type Evidence = "VERIFIED" | "INFERRED" | "UNKNOWN";
export type Role = "ADMIN" | "STANDARD" | "READ_ONLY" | "BILLING" | "EMAIL_ONLY";
export type PathId = "A" | "B" | "C" | "D";

export type Person = { id: string; name: string; email: string };

export type Manager = {
  id: string;
  name: string;
  users: { personId: string; role: Role }[];
};

export type Account = {
  id: string;
  name: string;
  vertical: "ECOMMERCE" | "LOCAL_SERVICES";
  objective: string;
  directUsers: { personId: string; role: Role }[];
  /** Agency person responsible for the account on the opportunities table. */
  agencyOwnerId?: string;
  filler?: boolean;
};

export type ManagerEdge = {
  managerId: string;
  clientId: string;
  owner: boolean;
  status: "ACTIVE" | "PENDING";
};

export type Campaign = {
  id: string;
  accountId: string;
  name: string;
  type: "SEARCH" | "SHOPPING" | "VIDEO";
  enabled: boolean;
  merchantId?: string;
  impressions30d: number;
};

export type Invitation = {
  status: "PENDING_APPROVAL" | "REQUESTED" | "REJECTED";
  createdOn?: string;
  origin: "MC" | "ADS" | "YOUTUBE_STUDIO";
  path?: PathId;
  rejectedOn?: string;
};

/** Facts. Status dimensions that can be computed are computed in derive.ts. */
export type ProductFact = {
  accountId: string;
  product: Product;
  eligibility: Eligibility;
  eligibilityReason: string;
  eligibilityEvidence: Evidence;
  eligibilitySource: string;
  relationship: Relationship;
  relationshipEvidence: Evidence;
  relationshipSource: string;
  externalId?: string;
  externalAdminId?: string;
  channelOwnerId?: string;
  invitation?: Invitation;
  events: { date: string; text: string }[];
  version: number;
  conversionEnabled?: boolean;
  primaryForGoal?: boolean;
  conversions30d?: number;
  baselineWeekly?: number;
  dropWindow?: string;
  migrationOn?: string;
  awaitingData?: boolean;
  evidenceUnknown?: boolean;
  unknownReason?: string;
};

export type EvalGrant = {
  personId: string;
  note: string;
  adsAccountId?: string;
  adsRole?: Role;
  merchantId?: string;
  merchantRole?: Role;
};

export type Limits = {
  maxDirectManagers: number;
  maxManagerAboveManager: number;
  maxDepth: number;
  maxPendingManagerInvitations: number;
};

export type Catalog = {
  today: string;
  limits: Limits;
  people: Person[];
  managers: Manager[];
  accounts: Account[];
  edges: ManagerEdge[];
  campaigns: Campaign[];
  products: ProductFact[];
  evalGrants: EvalGrant[];
};
