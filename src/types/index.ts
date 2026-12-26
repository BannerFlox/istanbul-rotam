export type IstanbulDistrict =
  | "Kadıköy"
  | "Beşiktaş"
  | "Karaköy"
  | "Üsküdar"
  | "Balat"
  | "Beyoğlu"
  | "Ortaköy"
  | "İstanbul Rota"
  | "Diğer";

export type PostVisibility = "public" | "private";
export type PostType = "memory" | "review" | "route";
export type MediaKind = "image" | "video";

export interface SharedRouteData {
  waypoints: RouteWaypoint[];
  steps: TransitRouteStep[];
  totalDurationMin: number;
  totalDistanceKm: number;
  transferCount: number;
  totalFareTry: number;
  cardType: CardType;
  usedLineCodes: string[];
}

export interface PostComment {
  id: string;
  postId: string;
  userId: string;
  username: string;
  content: string;
  parentId: string | null;
  upvotes: number;
  routeRating: number | null;
  createdAt: string;
}

export interface PlacePost {
  id: string;
  userId?: string;
  title: string;
  description: string;
  district: IstanbulDistrict | string;
  imageUrl: string;
  mediaUrls?: string[];
  mediaTypes?: MediaKind[];
  lat: number;
  lng: number;
  username: string;
  likes: number;
  likedByMe?: boolean;
  comments?: PostComment[];
  createdAt: string;
  transitTip?: string;
  visibility: PostVisibility;
  postType: PostType;
  pros?: string[];
  cons?: string[];
  rating?: number | null;
  routeData?: SharedRouteData | null;
  communityId?: string | null;
  isMock?: boolean;
}

export interface NewPostPayload {
  title: string;
  description: string;
  district: string;
  imageUrl: string;
  mediaFiles?: File[];
  lat: number;
  lng: number;
  username: string;
  transitTip?: string;
  visibility: PostVisibility;
  postType: PostType;
  pros?: string[];
  cons?: string[];
  rating?: number | null;
  routeData?: SharedRouteData | null;
  communityId?: string | null;
}

export interface DirectMessage {
  id: string;
  senderId: string;
  receiverId: string;
  content: string;
  createdAt: string;
  rawCreatedAt?: string;
}

export interface Community {
  id: string;
  name: string;
  slug: string;
  description: string;
  createdBy: string;
  createdAt: string;
  memberCount: number;
  isMember: boolean;
}

export interface EventRouteData {
  waypoints: RouteWaypoint[];
  coordinates: [number, number][];
  distanceKm: number;
  durationMin: number;
}

export interface GroupEvent {
  id: string;
  communityId: string;
  creatorId: string;
  creatorUsername?: string;
  title: string;
  description: string;
  status: "planned" | "active" | "completed";
  routeData: EventRouteData;
  createdAt: string;
  updatedAt?: string;
}

export interface EventLiveLocation {
  id?: string;
  eventId: string;
  userId: string;
  username: string;
  lat: number;
  lng: number;
  updatedAt: string;
}

export interface AuthUserProfile {
  id: string;
  email: string;
  username: string;
  role?: "user" | "admin";
}

export interface RailLine {
  id: string;
  code: string;
  name: string;
  terminals: string;
  type:
    | "Metro"
    | "Tramvay"
    | "Marmaray"
    | "Füniküler"
    | "Teleferik"
    | "Metrobüs"
    | string;
  status: "active" | "construction";
  color: string;
  stationIds: string[];
  spurStationIds: string[] | null;
}

export interface RailNetworkStation {
  id: string;
  name: string;
  lat: number;
  lng: number;
  lineIds: string[];
  activeLineIds: string[];
  constructionLineIds: string[];
  isTransfer: boolean;
  isTerminal: boolean;
  status: "active" | "construction";
}

export interface RailNetworkData {
  lines: RailLine[];
  stations: RailNetworkStation[];
  transfers: Array<[string, string, number]>;
}

export interface TransitRouteStep {
  id: string;
  kind: "walk" | "transit" | "transfer";
  title: string;
  subtitle: string;
  lineId?: string;
  lineCode?: string;
  lineType?: string;
  lineColor?: string;
  direction?: string;
  fromStation?: string;
  toStation?: string;
  stopCount?: number;
  durationMin: number;
  distanceMeters: number;
  fareTry?: number;
  coordinates: [number, number][];
}

export interface TransitItinerary {
  steps: TransitRouteStep[];
  totalDurationMin: number;
  totalDistanceKm: number;
  transferCount: number;
  boardingCount: number;
  metrobusStopCount: number;
  metrobusTierId: MetrobusTierId | null;
  totalFareTry: number;
  usedLineCodes: string[];
}

export interface IettRoute {
  code: string;
  name: string;
  routeName: string;
  direction: string;
  start: string;
  end: string;
  coordinates: [number, number][];
}

export type CardType = "tam" | "ogrenci" | "ogrenci_30_ustu" | "sosyal";

export type MetrobusTierId =
  | "1"
  | "2"
  | "3"
  | "4-9"
  | "10-15"
  | "16-21"
  | "22-27"
  | "28-33"
  | "34-43+";

export type TransitVehicle =
  | "metro"
  | "bus"
  | "metrobus"
  | "marmaray"
  | "tram"
  | "ferry"
  | "walk";

export type PlannerMode = "transit" | "custom" | "manual";

export interface CustomRouteStep {
  id: string;
  vehicle: TransitVehicle;
  lineCode: string;
  lineName: string;
  lineColor: string;
  fromStop: string;
  toStop: string;
  fromLat?: number;
  fromLng?: number;
  toLat?: number;
  toLng?: number;
  isCustomLine?: boolean;
  metrobusTierId?: MetrobusTierId;
  stopCount?: number;
  estimatedDurationMin: number;
  estimatedDistanceKm: number;
  coordinates: [number, number][];
  fareTry?: number;
}

export interface CustomRouteSummary {
  stepsWithFares: CustomRouteStep[];
  totalDurationMin: number;
  totalDistanceKm: number;
  totalWalkMin: number;
  transferCount: number;
  boardingCount: number;
  totalFareTry: number;
  usedLineCodes: string[];
}

export interface SavedRouteAlternative {
  id: string;
  name: string;
  steps: CustomRouteStep[];
  createdAt: string;
}

export interface CuratedTransitStop {
  name: string;
  lat: number;
  lng: number;
}

export interface CuratedTransitLine {
  code: string;
  name: string;
  vehicle: "bus" | "ferry";
  color: string;
  stops: CuratedTransitStop[];
}

export interface RouteWaypoint {
  id: string;
  label: string;
  lat: number;
  lng: number;
}

export interface FareCardTier {
  label: string;
  ilk_basim: number;
  aktarma_1: number;
  aktarma_2: number;
  aktarma_3_5: number;
  mavi_kart_aylik: number;
}

export interface MetrobusStopTier {
  id: MetrobusTierId;
  label: string;
  tam: number;
  ogrenci: number;
  ogrenci_30_ustu: number;
  sosyal: number;
}

export interface LimitedUseTicket {
  rides: number;
  label: string;
  price: number;
}

export interface TransitFaresConfig {
  currency: string;
  effectiveDate: string;
  source: string;
  cards: Record<CardType, FareCardTier>;
  metrobusTiers: MetrobusStopTier[];
  limitedUseTickets: LimitedUseTicket[];
}

export type ThemeMode = "dark" | "light";

export interface ToastMessage {
  id: string;
  type: "success" | "error" | "info";
  text: string;
}

export type SavedPlaceIcon = "home" | "school" | "work" | "stadium" | "star";

export interface SavedPlace {
  id: string;
  userId?: string;
  label: string;
  icon: SavedPlaceIcon;
  lat: number;
  lng: number;
  createdAt?: string;
}

export type NotificationType =
  | "comment"
  | "reply"
  | "dm"
  | "event_created"
  | "event_updated";

export interface AppNotification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  targetType: "post" | "dm" | "event" | "community";
  targetId?: string | null;
  targetUsername?: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface UserBadge {
  id: string;
  userId: string;
  code: string;
  title: string;
  description: string;
  color: string;
  points: number;
  earnedAt?: string;
}
