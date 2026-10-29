import createError, { HttpError } from 'http-errors';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import logger from 'morgan';

import indexRouter from './routes/index';
import healthRouter from './routes/health';
import apiRouter from './routes/api';
import { errorHandler } from './middlewares/error.middleware';
import { config } from './config/env';

const app = express();

app.use(logger('dev'));
// Frontend origins: any localhost port (flutter run picks a random one) + CORS_ORIGINS
app.use(cors({ origin: [/^http:\/\/localhost:\d+$/, ...config.corsOrigins] }));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

app.use('/', indexRouter);
app.use('/health', healthRouter);
app.use('/api', apiRouter);

app.use((req: Request, res: Response, next: NextFunction) => {
  next(createError(404));
});

app.use(errorHandler);

export default app;
