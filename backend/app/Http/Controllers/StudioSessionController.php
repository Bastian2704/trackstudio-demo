<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Enums\SessionAttendance;
use App\Http\Requests\IndexStudioSessionRequest;
use App\Http\Requests\RejectStudioSessionRequest;
use App\Http\Requests\RespondStudioSessionAttendanceRequest;
use App\Http\Requests\StoreStudioSessionRequest;
use App\Http\Requests\UpdateStudioSessionRequest;
use App\Http\Resources\StudioSessionResource;
use App\Models\StudioSession;
use App\Services\StudioSessionService;
use Auth0\Laravel\Users\StatelessUserContract;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

final class StudioSessionController extends Controller
{
    public function __construct(private StudioSessionService $sessions) {}

    public function index(IndexStudioSessionRequest $request): AnonymousResourceCollection
    {
        $calendario = $this->sessions->calendarFor(
            $this->user($request),
            CarbonImmutable::parse($request->string('from')->toString()),
            CarbonImmutable::parse($request->string('to')->toString()),
        );

        return StudioSessionResource::collection($calendario['sessions'])
            ->additional(['busy' => $calendario['busy']]);
    }

    public function store(StoreStudioSessionRequest $request): JsonResponse
    {
        return (new StudioSessionResource(
            $this->sessions->createSession($this->user($request), $request->validated())
        ))->response()->setStatusCode(201);
    }

    public function update(UpdateStudioSessionRequest $request, StudioSession $session): StudioSessionResource
    {
        return new StudioSessionResource(
            $this->sessions->updateSession($this->user($request), $session, $request->validated())
        );
    }

    public function cancel(Request $request, StudioSession $session): StudioSessionResource
    {
        return new StudioSessionResource($this->sessions->cancelSession($this->user($request), $session));
    }

    public function confirm(StudioSession $session): StudioSessionResource
    {
        return new StudioSessionResource($this->sessions->confirmSession($session));
    }

    public function reject(RejectStudioSessionRequest $request, StudioSession $session): StudioSessionResource
    {
        $reason = $request->validated('reason');

        return new StudioSessionResource($this->sessions->rejectSession($session, is_string($reason) ? $reason : null));
    }

    public function attendance(RespondStudioSessionAttendanceRequest $request, StudioSession $session): StudioSessionResource
    {
        return new StudioSessionResource($this->sessions->respondAttendance(
            $session,
            SessionAttendance::from($request->string('attendance')->toString()),
        ));
    }

    private function user(Request $request): StatelessUserContract
    {
        /** @var StatelessUserContract $user */
        $user = $request->user();

        return $user;
    }
}
