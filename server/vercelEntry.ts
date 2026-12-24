import { createApiApp, registerErrorHandler } from './createApp.ts';

const { app } = createApiApp({ backgroundRefresh: false });
registerErrorHandler(app);

export default app;
