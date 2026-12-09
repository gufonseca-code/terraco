import { mergeApplicationConfig, ApplicationConfig } from '@angular/core';
import { provideServerRendering, withRoutes } from '@angular/ssr';
import { appConfig } from './app.config';
import { serverRoutes } from './app.routes.server';
import { SERVER_BAIRROS_READER } from './core/bairros.service';
import { SERVER_LAUNCHES_READER } from './core/lancamentos.service';
import { createServerBairrosReader } from './core/server-bairros.reader';
import { createServerLaunchesReader } from './core/server-launches.reader';

const serverConfig: ApplicationConfig = {
  providers: [
    provideServerRendering(withRoutes(serverRoutes)),
    {
      provide: SERVER_LAUNCHES_READER,
      useFactory: createServerLaunchesReader,
    },
    {
      provide: SERVER_BAIRROS_READER,
      useFactory: createServerBairrosReader,
    },
  ],
};

export const config = mergeApplicationConfig(appConfig, serverConfig);
