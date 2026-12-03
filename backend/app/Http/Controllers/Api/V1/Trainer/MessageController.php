<?php

namespace App\Http\Controllers\Api\V1\Trainer;

use App\Http\Controllers\Controller;
use App\Models\Message;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class MessageController extends Controller
{
    use OwnsClients;

    /** GET /api/v1/trainer/conversations — un hilo por cliente, el más reciente primero. */
    public function index(Request $request): JsonResponse
    {
        $trainer = $request->user();
        $clients = $trainer->clients()->orderBy('name')->get(['id', 'name']);
        $messages = Message::where('trainer_id', $trainer->id)->orderByDesc('created_at')->orderByDesc('id')->get();

        $rows = $clients->map(function (User $c) use ($messages, $trainer) {
            $mine = $messages->where('client_id', $c->id);
            $last = $mine->first();

            return [
                'clientId' => $c->id,
                'name' => $c->name,
                'lastMessage' => $last?->body,
                'lastFromMe' => $last ? $last->sender_id === $trainer->id : null,
                'lastAt' => $last?->created_at->toIso8601String(),
                'unread' => $mine->where('sender_id', $c->id)->whereNull('read_at')->count(),
            ];
        })->sortByDesc(fn ($r) => $r['lastAt'] ?? '')->values();

        return response()->json(['data' => $rows]);
    }

    /** GET /api/v1/trainer/conversations/{client} — mensajes del hilo; marca como leídos los del cliente. */
    public function show(Request $request, int $client): JsonResponse
    {
        $trainer = $request->user();
        $model = $this->ownedClient($trainer, $client);

        Message::where('trainer_id', $trainer->id)->where('client_id', $model->id)
            ->where('sender_id', $model->id)->whereNull('read_at')
            ->update(['read_at' => now()]);

        $messages = Message::where('trainer_id', $trainer->id)->where('client_id', $model->id)
            ->orderBy('created_at')->orderBy('id')->limit(200)->get();

        return response()->json(['data' => $messages->map(fn (Message $m) => $this->present($m, $trainer))]);
    }

    /** POST /api/v1/trainer/conversations/{client} — el entrenador escribe al cliente. */
    public function store(Request $request, int $client): JsonResponse
    {
        $trainer = $request->user();
        $model = $this->ownedClient($trainer, $client);
        $body = trim($request->validate(['body' => ['required', 'string', 'max:2000']])['body']);
        abort_if($body === '', 422, 'El mensaje está vacío.');

        $message = Message::create([
            'trainer_id' => $trainer->id, 'client_id' => $model->id, 'sender_id' => $trainer->id, 'body' => $body,
        ]);

        return response()->json(['data' => $this->present($message, $trainer)], 201);
    }

    private function present(Message $m, User $trainer): array
    {
        return [
            'id' => $m->id,
            'body' => $m->body,
            'fromMe' => $m->sender_id === $trainer->id,
            'createdAt' => $m->created_at->toIso8601String(),
        ];
    }
}
