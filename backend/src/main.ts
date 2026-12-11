import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module.js';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ACCESS_TOKEN_COOKIE } from './auth/auth.helper.js';

async function bootstrap() {
    const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });

    app.enableShutdownHooks();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.enableCors({
        origin: app.get(ConfigService).get<string>('auth.frontendUrl'),
        credentials: true
    });
    app.useGlobalPipes(new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true
    }));
    
    const swaggerConfig = new DocumentBuilder()
        .setTitle('Travel Planning and Booking API')
        .setVersion('1.0')
        .addCookieAuth(ACCESS_TOKEN_COOKIE)
        .build();
    SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, swaggerConfig), {
        swaggerOptions: { withCredentials: true, persistAuthorization: true },
        customCss: `
            .swagger-ui .responses-inner > table.responses-table { display: none; }
            .swagger-ui .responses-inner > div > h4 { display: none; }
        `
    });

    await app.listen(process.env.PORT ?? 3000);
}

await bootstrap();
