import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { FavouriteType } from '../database/schemas/favourite.schema.js';
import { UserRole } from '../database/schemas/user.schema.js';
import {
  AddFavouriteDto,
  FavouriteItemDto,
  FavouriteParamDto,
  FavouriteStatusDto,
  FavouritesPageDto,
  ListFavouritesQueryDto,
  RemoveFavouriteResponseDto,
} from './dto/favourites.dto.js';
import { FavouritesService } from './favourites.service.js';

@ApiTags('Favourites')
@ApiCookieAuth()
@ApiUnauthorizedResponse({ description: 'Not logged in' })
@ApiForbiddenResponse({ description: 'Registered user access required' })
@Roles(UserRole.USER)
@Controller('favourites')
export class FavouritesController {
  constructor(private readonly favouritesService: FavouritesService) {}

  @Get()
  @ApiOperation({ summary: 'List your saved hotels and public itineraries, 10 per page (BON-02, GEN-05)' })
  @ApiOkResponse({ type: FavouritesPageDto })
  @ApiBadRequestResponse({ description: 'Invalid page or itemType filter' })
  list(@CurrentUser('id') userId: string, @Query() query: ListFavouritesQueryDto): Promise<FavouritesPageDto> {
    return this.favouritesService.list(userId, query);
  }

  @Get('check/:itemType/:itemId')
  @ApiOperation({ summary: 'Check whether a hotel or public itinerary is in your favourites (BON-02)' })
  @ApiParam({ name: 'itemType', enum: FavouriteType })
  @ApiParam({ name: 'itemId', description: 'Hotel or itinerary id' })
  @ApiOkResponse({ type: FavouriteStatusDto })
  @ApiBadRequestResponse({ description: 'Invalid itemType or itemId' })
  check(@CurrentUser('id') userId: string, @Param() params: FavouriteParamDto): Promise<FavouriteStatusDto> {
    return this.favouritesService.isFavourite(userId, params.itemType, params.itemId);
  }

  @Post()
  @ApiOperation({ summary: 'Save an active hotel or public itinerary to your favourites (BON-02)' })
  @ApiCreatedResponse({ type: FavouriteItemDto })
  @ApiBadRequestResponse({ description: 'Invalid itemType or itemId' })
  @ApiNotFoundResponse({ description: 'Active hotel or public itinerary not found' })
  @ApiConflictResponse({ description: 'Already saved to favourites' })
  add(@CurrentUser('id') userId: string, @Body() dto: AddFavouriteDto): Promise<FavouriteItemDto> {
    return this.favouritesService.add(userId, dto);
  }

  @Delete(':itemType/:itemId')
  @ApiOperation({ summary: 'Remove a hotel or public itinerary from your favourites (BON-02)' })
  @ApiParam({ name: 'itemType', enum: FavouriteType })
  @ApiParam({ name: 'itemId', description: 'Hotel or itinerary id' })
  @ApiOkResponse({ type: RemoveFavouriteResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid itemType or itemId' })
  @ApiNotFoundResponse({ description: 'Favourite not found' })
  remove(@CurrentUser('id') userId: string, @Param() params: FavouriteParamDto): Promise<RemoveFavouriteResponseDto> {
    return this.favouritesService.remove(userId, params.itemType, params.itemId);
  }
}
