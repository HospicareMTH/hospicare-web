export {
  type AttachmentsTab,
  loadInterviewAttachmentsEditorTab,
  loadInterviewAttachmentsTab,
} from "./components/interview-attachments-tab";
export { PhysicalEvaluationAttachmentsSection } from "./components/physical-evaluation-attachments-section";
export { handleAttachmentOpenRequest } from "./open-route";
export type { AttachmentTargetKind } from "./schemas";
export {
  type AnnexPrint,
  type AttachmentsReport,
  findAttachmentTargetKinds,
  getAttachmentsReport,
  listAnnexPrints,
} from "./service";
