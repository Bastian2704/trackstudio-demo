<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\Resources\NotificationResource;
use App\Models\Notification;
use App\Services\NotificationService;
use Auth0\Laravel\Users\StatelessUserContract;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

final class NotificationController extends Controller
{
    public function __construct(private NotificationService $notifications) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $avisos = $this->notifications->listFor($this->user($request));

        return NotificationResource::collection($avisos['data'])
            ->additional(['meta' => ['unread_count' => $avisos['unread_count']]]);
    }

    public function read(Notification $notification): NotificationResource
    {
        return new NotificationResource($this->notifications->markRead($notification));
    }

    public function readAll(Request $request): JsonResponse
    {
        $this->notifications->markAllRead($this->user($request));

        return response()->json(['meta' => ['unread_count' => 0]]);
    }

    private function user(Request $request): StatelessUserContract
    {
        /** @var StatelessUserContract $user */
        $user = $request->user();

        return $user;
    }
}
