<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\Requests\IndexStudioSessionRequest;
use App\Http\Requests\StoreStudioSessionRequest;
use App\Http\Requests\UpdateStudioSessionRequest;
use App\Http\Resources\StudioSessionResource;
use App\Models\StudioSession;
use App\Services\StudioSessionService;
use Auth0\Laravel\Users\StatelessUserContract;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

final class StudioSessionController extends Controller
{
    public function __construct(private StudioSessionService $sessions) {}

    public function index(IndexStudioSessionRequest $request): AnonymousResourceCollection
    {
        return StudioSessionResource::collection($this->sessions->listInRange(
            CarbonImmutable::parse($request->string('from')->toString()),
            CarbonImmutable::parse($request->string('to')->toString()),
        ));
    }

    public function store(StoreStudioSessionRequest $request): JsonResponse
    {
        /** @var StatelessUserContract $productor */
        $productor = $request->user();

        return (new StudioSessionResource(
            $this->sessions->createSession($productor, $request->validated())
        ))->response()->setStatusCode(201);
    }

    public function update(UpdateStudioSessionRequest $request, StudioSession $session): StudioSessionResource
    {
        return new StudioSessionResource($this->sessions->updateSession($session, $request->validated()));
    }

    public function cancel(StudioSession $session): StudioSessionResource
    {
        return new StudioSessionResource($this->sessions->cancelSession($session));
    }
}
