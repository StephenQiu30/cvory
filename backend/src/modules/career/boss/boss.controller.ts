import {
  Controller,
  Get,
  Header,
  HttpCode,
  Post,
  UseGuards,
} from '@nestjs/common';
import { type ApiSchemas, ContractBody } from '../../../common';
import { type AuthClaims, CurrentUser, JwtAuthGuard } from '../../auth';
import { BossAdapter } from './adapter';
import { BossConnectionService } from './connection.service';
import { BossDiscovery } from './discovery.service';
import { BossDispatch } from './dispatch.service';
import { BossReviewService } from './review.service';
import { BossReceipts } from './receipt.service';

@Controller('career/boss')
@UseGuards(JwtAuthGuard)
export class BossController {
  constructor(
    private readonly gateway: BossAdapter,
    private readonly connections: BossConnectionService,
    private readonly discovery: BossDiscovery,
    private readonly reviews: BossReviewService,
    private readonly dispatch: BossDispatch,
    private readonly receipts: BossReceipts
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  status(@CurrentUser() user: AuthClaims): Promise<ApiSchemas['BossStatus']> {
    return this.connections.status(user.sub);
  }

  @Post('offer')
  @HttpCode(200)
  async offer(
    @CurrentUser() user: AuthClaims
  ): Promise<ApiSchemas['BossOffer']> {
    return (await this.gateway.binding(user.sub)).offer;
  }

  @Post('grant')
  @HttpCode(200)
  async grant(
    @CurrentUser() user: AuthClaims,
    @ContractBody('BossGrant') input: ApiSchemas['BossGrant']
  ): Promise<ApiSchemas['BossStatus']> {
    await this.connections.grant(user.sub, input);
    return this.status(user);
  }

  @Post('sync')
  @HttpCode(200)
  async sync(
    @CurrentUser() user: AuthClaims,
    @ContractBody('BossSync') input: ApiSchemas['BossSync']
  ): Promise<ApiSchemas['BossStatus']> {
    await this.discovery.sync(user.sub, input);
    return this.status(user);
  }

  @Post('review')
  @HttpCode(200)
  review(
    @CurrentUser() user: AuthClaims,
    @ContractBody('BossSelection') input: ApiSchemas['BossSelection']
  ): Promise<ApiSchemas['BossReview']> {
    return this.reviews.preview(user.sub, input);
  }

  @Post('submit')
  @HttpCode(200)
  async submit(
    @CurrentUser() user: AuthClaims,
    @ContractBody('BossSubmit') input: ApiSchemas['BossSubmit']
  ): Promise<ApiSchemas['BossStatus']> {
    await this.dispatch.submit(user.sub, input);
    return this.status(user);
  }

  @Post('verify')
  @HttpCode(200)
  async verify(
    @CurrentUser() user: AuthClaims,
    @ContractBody('BossQuery') input: ApiSchemas['BossQuery']
  ): Promise<ApiSchemas['BossStatus']> {
    await this.receipts.verify(user.sub, input.attempt_id);
    return this.status(user);
  }

  @Post('schedule')
  @HttpCode(200)
  async schedule(
    @CurrentUser() user: AuthClaims,
    @ContractBody('BossSchedule') input: ApiSchemas['BossSchedule']
  ): Promise<ApiSchemas['BossStatus']> {
    await this.discovery.schedule(user.sub, input);
    return this.status(user);
  }

  @Post('control')
  @HttpCode(200)
  async control(
    @CurrentUser() user: AuthClaims,
    @ContractBody('BossControl') input: ApiSchemas['BossControl']
  ): Promise<ApiSchemas['BossStatus']> {
    await this.connections.control(user.sub, input);
    return this.status(user);
  }
}
