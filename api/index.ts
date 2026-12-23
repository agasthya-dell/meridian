import { createApiApp, registerErrorHandler } from '../server/createApp.ts';

const { app } = createApiApp({ backgroundRefresh: false });
registerErrorHandler(app);

export default app;
