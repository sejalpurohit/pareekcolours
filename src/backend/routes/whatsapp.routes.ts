import 'server-only';
import { withApi } from '@backend/http/handler';
import { verifyWhatsAppWebhookController, handleWhatsAppWebhookController } from '@backend/controllers/whatsapp.controller';

export const verifyWhatsAppWebhookRoute = withApi({auth: "none", skipOriginCheck: true}, verifyWhatsAppWebhookController);
export const handleWhatsAppWebhookRoute = withApi({auth: "none", skipOriginCheck: true}, handleWhatsAppWebhookController);
