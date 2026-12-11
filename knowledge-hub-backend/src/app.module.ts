import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MongooseModule } from '@nestjs/mongoose';
import { MailerModule } from '@nestjs-modules/mailer';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DocumentModule } from './document/document.module';
import { DocumentEntity } from './document/entities/document.entity';
import { DocumentReviewEntity } from './document/entities/document-review.entity';
import { AuthModule } from './auth/auth.module';
import { UserEntity } from './user/entities/user.entity';
import { RoleEntity } from './user/entities/role.entity';
import { UserRoleEntity } from './user/entities/user-role.entity';
import { PermissionEntity } from './user/entities/permission.entity';
import { RolePermissionEntity } from './user/entities/role-permission.entity';
import { UserPermissionEntity } from './user/entities/user-permission.entity';
import { TeamEntity } from './team/entities/team.entity';
import { TeamMemberEntity } from './team/entities/team-member.entity';
import { TeamModule } from './team/team.module';
import { RedisModule } from './redis/redis.module';
import { MqModule } from './mq/mq.module';
import { PipelineModule } from './pipeline/pipeline.module';
import { StorageModule } from './storage/storage.module';
import { SearchModule } from './search/search.module';
import { AiModule } from './ai/ai.module';
import { GraphModule } from './graph/graph.module';
import { AiSessionEntity } from './ai/entities/ai-session.entity';
import { AiMessageEntity } from './ai/entities/ai-message.entity';
import { CategoryEntity } from './document/entities/category.entity';
import { CommentEntity } from './document/entities/comment.entity';
import { DocumentLikeEntity } from './document/entities/document-like.entity';
import { DocumentFavoriteEntity } from './document/entities/document-favorite.entity';
import { DocumentShareEntity } from './document/entities/document-share.entity';
import { DocumentVersionEntity } from './document/entities/document-version.entity';
import { NotificationEntity } from './notification/notification.entity';
import { NotificationModule } from './notification/notification.module';

/**
 * 应用根模块：负责装配全局配置、多模数据源（Redis / PostgreSQL / MongoDB）、
 * 基础设施模块（MQ / 存储 / 知识管线）与业务功能模块（文档 / 鉴权 / 团队 / 搜索 / AI / 图谱 / 通知）。
 */
@Module({
  imports: [
    // 全局环境变量加载（.env）
    ConfigModule.forRoot({ isGlobal: true }),
    // Redis：对话短期记忆热窗口、邮箱激活与密码重置验证码
    RedisModule,
    // SMTP 邮件服务：注册激活与找回密码验证码
    MailerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        transport: {
          host: configService.get<string>('MAIL_HOST'),
          port: Number(configService.get<string>('MAIL_PORT')),
          secure: configService.get<string>('MAIL_SECURE') === 'true',
          auth: {
            user: configService.get<string>('MAIL_USER'),
            pass: configService.get<string>('MAIL_PASS'),
          },
        },
        defaults: {
          from: configService.get<string>('MAIL_FROM'),
        },
      }),
    }),
    // 基础设施与异步管线：先于业务模块装配，供文档发布/检索/图谱模块复用
    PipelineModule,
    MqModule,
    StorageModule,
    // PostgreSQL（TypeORM）：存放用户/权限/团队/文档元数据/审核/版本/会话等强结构化数据
    // 注意：synchronize=false，表结构统一由 init-scripts/postgresql/init.sql 维护
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres' as const,
        host: config.get<string>('POSTGRES_HOST', 'localhost'),
        port: config.get<number>('POSTGRES_PORT', 5432),
        username: config.get<string>('POSTGRES_USER', 'user'),
        password: config.get<string>('POSTGRES_PASSWORD', '123456'),
        database: config.get<string>('POSTGRES_DB', 'knowledge_hub'),
        entities: [
          DocumentEntity,
          DocumentReviewEntity,
          UserEntity,
          RoleEntity,
          UserRoleEntity,
          PermissionEntity,
          RolePermissionEntity,
          UserPermissionEntity,
          TeamEntity,
          TeamMemberEntity,
          AiSessionEntity,
          AiMessageEntity,
          CategoryEntity,
          CommentEntity,
          DocumentLikeEntity,
          DocumentFavoriteEntity,
          DocumentShareEntity,
          DocumentVersionEntity,
          NotificationEntity,
        ],
        synchronize: false,
      }),
    }),
    // MongoDB（Mongoose）：专门存放文档 Markdown 正文（document_content），与 PG 元数据解耦
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri: config.get<string>(
          'MONGO_URI',
          'mongodb://mongo_user:mongo_pass123@localhost:27017/knowledge_hub?authSource=admin',
        ),
      }),
    }),
    // 业务模块
    NotificationModule,
    DocumentModule,
    AuthModule,
    TeamModule,
    SearchModule,
    AiModule,
    GraphModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
