import createError, { HttpError } from 'http-errors';
import express, { Request, Response, NextFunction } from 'express';
import logger from 'morgan';

import indexRouter from './routes/index';
import healthRouter from './routes/health';
import apiRouter from './routes/api';
import { errorHandler } from './middlewares/error.middleware';

const app = express();

app.use(logger('dev'));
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
