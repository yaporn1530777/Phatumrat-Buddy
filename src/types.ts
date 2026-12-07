import { Timestamp } from 'firebase/firestore';
import { DivisionId } from './data/amphoeCatalog';

export type OfficerTier = 'lead' | 'staff';

export type WorkGroupKey =
  | 'registration_queue'
  | 'licensing'
  | 'damrongdhama'
  | 'local_admin'
  | 'district_office'
  | 'mobile_unit';

export type OfficerPermissionKey =
  | 'queue_caller'
  | 'pre_verify'
  | 'case_management'
  | 'security_tips'
  | 'dashboard_view'
  | 'news_management';

export interface UserProfileRecord {
  uid: string;
  displayName: string;
  phone?: string;
  photoURL?: string;
  role: 'citizen' | 'officer';
  officerTier?: OfficerTier;
  assignedDivisions?: WorkGroupKey[];
  officerPosition?: string;
  officerPermissions?: OfficerPermissionKey[];
  accessibilityMode: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SmartQueueRecord {
  id: string;
  userId: string;
  citizenName: string;
  ticketNumber: string;
  divisionId: DivisionId;
  serviceId: string;
  serviceName: string;
  branch: 'district_office' | 'municipality_pathumrat' | 'amphoe_yim';
  date: string;
  timeSlot: string;
  status: 'waiting' | 'pre_checked' | 'called' | 'serving' | 'completed' | 'cancelled';
  counterNumber?: string;
  preVerifyStatus: 'pending' | 'uploaded' | 'approved' | 'needs_fix';
  uploadedDocNames?: string[];
  uploadedDocSummary?: string;
  docPreviewDataUrl?: string;
  officerNote?: string;
  rated?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PermitRecord {
  id: string;
  userId: string;
  applicantName: string;
  permitCategory:
    | 'firearm_p3_p4'
    | 'hotel_service_pawn'
    | 'antique_auction'
    | 'fundraising_gambling_b'
    | 'foundation_association';
  requestType: 'new' | 'renew';
  subjectTitle: string;
  details: string;
  status: 'submitted' | 'document_check' | 'field_inspection' | 'approved' | 'rejected';
  officerNote?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface DamrongdhamaRecord {
  id: string;
  userId: string;
  reporterName: string;
  caseType: 'complaint' | 'mediation';
  category: string;
  topic: string;
  description: string;
  gpsLat?: number;
  gpsLng?: number;
  locationText?: string;
  evidenceDataUrl?: string;
  status: 'received' | 'investigating' | 'mediation_scheduled' | 'resolved';
  timelineNote?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface DisasterReportRecord {
  id: string;
  userId: string;
  reporterName: string;
  disasterType: 'flood' | 'fire' | 'drought' | 'storm';
  subdistrict: string;
  villageNo: string;
  affectedMembers: number;
  assistanceNeeded: 'relief_bag' | 'compensation' | 'both';
  gpsLat?: number;
  gpsLng?: number;
  description: string;
  status: 'reported' | 'verifying' | 'relief_dispatched' | 'completed';
  officerNote?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SecurityTipRecord {
  id: string;
  trackingCode: string;
  tipCategory: 'narcotics' | 'crime' | 'illegal_weapon' | 'human_trafficking';
  subdistrict: string;
  locationDetail: string;
  description: string;
  isAnonymous: true;
  status: 'received' | 'forwarded_security' | 'closed';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StatusRequestRecord {
  id: string;
  userId: string;
  applicantName: string;
  requestType: 'non_thai_id' | 'travel_out_area' | 'nationality_tracking';
  referenceNo?: string;
  destinationProvince?: string;
  reason: string;
  status: 'submitted' | 'reviewing' | 'approved' | 'rejected';
  officerNote?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ReminderRecord {
  id: string;
  userId: string;
  docType: 'national_id' | 'firearm_license' | 'business_license' | 'other_permit';
  title: string;
  referenceNo?: string;
  expiryDate: string;
  notifyBeforeDays: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MobileUnitRecord {
  id: string;
  userId: string;
  patientName: string;
  conditionType: 'bedridden' | 'elderly_80plus' | 'disability';
  serviceNeeded: string;
  subdistrict: string;
  address: string;
  phone: string;
  preferredDate: string;
  informantName?: string;
  informantCitizenId?: string;
  informantAddress?: string;
  informantRelation?: string;
  patientCitizenId?: string;
  patientRegisteredAddress?: string;
  patientPhone?: string;
  physicalConditionDetail?: string;
  stayLocationType?: 'home' | 'hospital';
  stayLocationSummary?: string;
  doctorApprovalName?: string;
  mover1Info?: string;
  mover2Info?: string;
  gpsLat?: number;
  gpsLng?: number;
  patientPhotoDataUrl?: string;
  houseMapDataUrl?: string;
  status: 'requested' | 'scheduled' | 'dispatched' | 'completed';
  officerNote?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ChecklistItem {
  id: string;
  label: string;
  note?: string;
  checked: boolean;
}

export interface SavedChecklistRecord {
  id: string;
  userId: string;
  title: string;
  question: string;
  items: ChecklistItem[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface OfficeRequestRecord {
  id: string;
  userId: string;
  applicantName: string;
  requestCategory:
    | 'official_letter'
    | 'hall_booking'
    | 'info_request'
    | 'finance_coordination'
    | 'general_coordination';
  organizationName?: string;
  subject: string;
  targetDate?: string;
  phone?: string;
  details: string;
  status: 'submitted' | 'in_review' | 'approved' | 'completed' | 'rejected';
  officerNote?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CounterFeedbackRecord {
  id: string;
  userId: string;
  queueId: string;
  counterNumber: string;
  serviceName: string;
  rating: number;
  comment?: string;
  createdAt?: Timestamp;
}

export type AnnouncementCategory =
  | 'general'
  | 'service_notice'
  | 'mobile_unit'
  | 'event'
  | 'urgent';

export type AnnouncementStatus = 'published' | 'draft' | 'archived';

export interface DistrictAnnouncementRecord {
  id: string;
  title: string;
  category: AnnouncementCategory;
  summary?: string;
  content: string;
  imageDataUrl?: string;
  attachmentUrl?: string;
  isPinned: boolean;
  status: AnnouncementStatus;
  publishedDate: string;
  authorUid: string;
  authorName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}
